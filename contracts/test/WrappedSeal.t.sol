// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {WrappedSeal} from "../src/WrappedSeal.sol";

contract MockStatus {
    bool public registered = true;
    uint8 public alg = 1;
    uint256 public keyLen = 2592;
    bool public pop = true;
    bool public empty;

    function set(bool r, uint8 a, uint256 l, bool p, bool e) external {
        (registered, alg, keyLen, pop, empty) = (r, a, l, p, e);
    }

    fallback(bytes calldata) external returns (bytes memory) {
        if (empty) return "";
        bytes memory key = new bytes(registered ? keyLen : 0);
        if (key.length > 0) key[0] = 0x5a;
        return abi.encode(registered, registered ? alg : 0, key, pop);
    }
}

contract MockVerify {
    bytes32 public sigHash;
    bytes32 public msgHash;
    bool public empty;
    uint256 public lastKeyLen;

    function expect(bytes calldata s, bytes calldata m) external {
        sigHash = keccak256(s);
        msgHash = keccak256(m);
    }

    function setEmpty(bool e) external {
        empty = e;
    }

    fallback(bytes calldata data) external returns (bytes memory) {
        if (empty) return "";
        (bytes memory pk, bytes memory s, bytes memory m) = abi.decode(data[4:], (bytes, bytes, bytes));
        return abi.encode(pk.length == 2592 && keccak256(s) == sigHash && keccak256(m) == msgHash);
    }
}

contract WrappedSealTest is Test {
    address constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address constant STATUS = 0x0000000000000000000000000000000000000a02;
    address constant OWNER = address(0xA11CE);
    string constant SUMMARY =
        "qorechain-wrapped/v1 diana qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55 txs 13 quantum-safe 12 swaps 4 since 2026-11-27 height 10871500";

    WrappedSeal seal;
    MockStatus status;
    MockVerify verifier;
    bytes sig;

    function setUp() public {
        vm.etch(VERIFY, address(new MockVerify()).code);
        vm.etch(STATUS, address(new MockStatus()).code);
        status = MockStatus(STATUS);
        verifier = MockVerify(VERIFY);
        status.set(true, 1, 2592, true, false);
        seal = new WrappedSeal("qorechain-diana");
        sig = new bytes(4627);
        sig[7] = 0x01;
        verifier.expect(sig, seal.signedBytes(SUMMARY));
    }

    function test_signedBytes_isQoreSignMessageSigningV1() public view {
        assertEq(seal.signedBytes("hello"), bytes("qorechain-msg-v1|qorechain-diana|hello"));
    }

    function test_valid() public view {
        (uint8 s, bytes32 k) = seal.check(OWNER, SUMMARY, sig);
        assertEq(s, seal.VALID());
        bytes memory key = new bytes(2592);
        key[0] = 0x5a;
        assertEq(k, keccak256(key));
    }

    function test_badSignature_otherSummary() public view {
        (uint8 s,) = seal.check(OWNER, string.concat(SUMMARY, " "), sig);
        assertEq(s, seal.BAD_SIGNATURE());
    }

    function test_badSignature_otherSignature() public {
        sig[0] = 0xff;
        (uint8 s,) = seal.check(OWNER, SUMMARY, sig);
        assertEq(s, seal.BAD_SIGNATURE());
    }

    function test_otherChain_neverValid() public {
        WrappedSeal vladi = new WrappedSeal("qorechain-vladi");
        (uint8 s,) = vladi.check(OWNER, SUMMARY, sig);
        assertEq(s, vladi.BAD_SIGNATURE());
    }

    function test_noKey() public {
        status.set(false, 1, 2592, true, false);
        (uint8 s, bytes32 k) = seal.check(OWNER, SUMMARY, sig);
        assertEq(s, seal.NO_TRUSTED_KEY());
        assertEq(k, bytes32(0));
    }

    function test_noPossessionProof() public {
        status.set(true, 1, 2592, false, false);
        (uint8 s, bytes32 k) = seal.check(OWNER, SUMMARY, sig);
        assertEq(s, seal.NO_TRUSTED_KEY());
        assertTrue(k != bytes32(0));
    }

    function test_wrongAlgorithmOrLength() public {
        status.set(true, 2, 2592, true, false);
        (uint8 s,) = seal.check(OWNER, SUMMARY, sig);
        assertEq(s, seal.NO_TRUSTED_KEY());
        status.set(true, 1, 1312, true, false);
        (s,) = seal.check(OWNER, SUMMARY, sig);
        assertEq(s, seal.NO_TRUSTED_KEY());
    }

    function test_malformed() public view {
        (uint8 s,) = seal.check(OWNER, "", sig);
        assertEq(s, seal.MALFORMED());
        (s,) = seal.check(OWNER, SUMMARY, new bytes(64));
        assertEq(s, seal.MALFORMED());
        (s,) = seal.check(address(0), SUMMARY, sig);
        assertEq(s, seal.MALFORMED());
        bytes memory big = new bytes(1025);
        (s,) = seal.check(OWNER, string(big), sig);
        assertEq(s, seal.MALFORMED());
    }

    function test_verifierUnavailable() public {
        status.set(true, 1, 2592, true, true);
        (uint8 s,) = seal.check(OWNER, SUMMARY, sig);
        assertEq(s, seal.VERIFIER_UNAVAILABLE());
        status.set(true, 1, 2592, true, false);
        verifier.setEmpty(true);
        (s,) = seal.check(OWNER, SUMMARY, sig);
        assertEq(s, seal.VERIFIER_UNAVAILABLE());
    }

    function testFuzz_anyChangeToTheSummaryBreaksTheSeal(string calldata other) public view {
        vm.assume(keccak256(bytes(other)) != keccak256(bytes(SUMMARY)));
        vm.assume(bytes(other).length > 0 && bytes(other).length <= 1024);
        (uint8 s,) = seal.check(OWNER, other, sig);
        assertEq(s, seal.BAD_SIGNATURE());
    }

    function testFuzz_neverReverts(address a, bytes calldata s, string calldata m) public view {
        seal.check(a, m, s);
    }

    function test_constructor_needsAChainId() public {
        vm.expectRevert(bytes("chain"));
        new WrappedSeal("");
    }

    function test_summaryAtTheLimitIsChecked() public {
        bytes memory b = new bytes(1024);
        for (uint256 i; i < b.length; i++) b[i] = "x";
        string memory atLimit = string(b);
        verifier.expect(sig, seal.signedBytes(atLimit));
        (uint8 s,) = seal.check(OWNER, atLimit, sig);
        assertEq(s, seal.VALID());
    }

    function test_signatureOneByteOff_isMalformed() public view {
        (uint8 s,) = seal.check(OWNER, SUMMARY, new bytes(4626));
        assertEq(s, seal.MALFORMED());
        (s,) = seal.check(OWNER, SUMMARY, new bytes(4628));
        assertEq(s, seal.MALFORMED());
    }

    /// The exact line the web app builds (stats.ts sealLine), persona included.
    function test_webAppSealLine_verifies() public {
        string memory line =
            "qorechain-wrapped/v1 diana qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55 txs 2 quantum-safe 1 swaps 3 persona Trader since 2026-11-27 height 10901277";
        verifier.expect(sig, seal.signedBytes(line));
        (uint8 s,) = seal.check(OWNER, line, sig);
        assertEq(s, seal.VALID());
        (s,) = seal.check(OWNER, SUMMARY, sig); // the old line no longer matches
        assertEq(s, seal.BAD_SIGNATURE());
    }

    function testFuzz_wrongSignatureLength_isAlwaysMalformed(uint16 len) public view {
        vm.assume(len != 4627);
        (uint8 s, bytes32 k) = seal.check(OWNER, SUMMARY, new bytes(len));
        assertEq(s, seal.MALFORMED());
        assertEq(k, bytes32(0));
    }
}
