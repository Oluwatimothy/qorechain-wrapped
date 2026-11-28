// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title WrappedSeal
/// @notice Checks that a QoreChain Wrapped card was sealed by the account it describes.
///
/// The owner signs the card's one-line summary in QoreX (QoreSign message-signing-v1:
/// ML-DSA-87 over "qorechain-msg-v1|<chainId>|<summary>"). `check` rebuilds those bytes,
/// reads the account's key from QoreChain's registry (pqcKeyStatus, 0x..0a02) and verifies
/// the signature (pqcVerify, 0x..0a01). It is a view: anyone can check any card, for free,
/// as often as they like, and nobody can seal a card for an account they do not control.
///
/// Stamps (the public wall) are tiny hybrid-signed transfers to this contract's address,
/// carrying the card's fingerprint in the memo. No owner, no admin, no upgrade.
contract WrappedSeal {
    address internal constant PQC_VERIFY = 0x0000000000000000000000000000000000000a01;
    address internal constant PQC_KEY_STATUS = 0x0000000000000000000000000000000000000a02;
    uint8 internal constant ALG_ML_DSA_87 = 1;
    uint256 internal constant ML_DSA_87_PUBKEY_LEN = 2592;
    uint256 internal constant ML_DSA_87_SIG_LEN = 4627;
    uint256 public constant MAX_SUMMARY = 1024;

    /// @notice Outcomes of `check`, from best to worst.
    uint8 public constant VALID = 0;
    uint8 public constant NO_TRUSTED_KEY = 1; //  not registered, not ML-DSA-87, or no proof of possession
    uint8 public constant BAD_SIGNATURE = 2;
    uint8 public constant MALFORMED = 3; //       empty or oversized summary, wrong signature length
    uint8 public constant VERIFIER_UNAVAILABLE = 4; // the precompiles answered with empty data

    string public chainId;

    constructor(string memory chainId_) {
        require(bytes(chainId_).length != 0, "chain");
        chainId = chainId_;
    }

    /// @notice The bytes the owner's ML-DSA-87 key signs.
    function signedBytes(string calldata summary) public view returns (bytes memory) {
        return abi.encodePacked("qorechain-msg-v1|", chainId, "|", summary);
    }

    /// @notice Check a sealed card. Never reverts on bad input; it says what is wrong.
    /// @return status VALID, NO_TRUSTED_KEY, BAD_SIGNATURE, MALFORMED or VERIFIER_UNAVAILABLE
    /// @return keyHash keccak256 of the account's registered ML-DSA-87 key (0 if none)
    function check(address account, string calldata summary, bytes calldata signature)
        external
        view
        returns (uint8 status, bytes32 keyHash)
    {
        uint256 len = bytes(summary).length;
        if (account == address(0) || len == 0 || len > MAX_SUMMARY || signature.length != ML_DSA_87_SIG_LEN) {
            return (MALFORMED, bytes32(0));
        }

        (bool ok, bytes memory ret) =
            PQC_KEY_STATUS.staticcall(abi.encodeWithSignature("pqcKeyStatus(address)", account));
        if (!ok || ret.length < 128) return (VERIFIER_UNAVAILABLE, bytes32(0));
        (bool registered, uint8 alg, bytes memory pk, bool pop) = abi.decode(ret, (bool, uint8, bytes, bool));
        if (!registered) return (NO_TRUSTED_KEY, bytes32(0));
        keyHash = keccak256(pk);
        if (alg != ALG_ML_DSA_87 || !pop || pk.length != ML_DSA_87_PUBKEY_LEN) return (NO_TRUSTED_KEY, keyHash);

        (ok, ret) = PQC_VERIFY.staticcall(
            abi.encodeWithSignature("pqcVerify(bytes,bytes,bytes)", pk, signature, signedBytes(summary))
        );
        if (!ok || ret.length < 32) return (VERIFIER_UNAVAILABLE, keyHash);
        return (abi.decode(ret, (bool)) ? VALID : BAD_SIGNATURE, keyHash);
    }
}
