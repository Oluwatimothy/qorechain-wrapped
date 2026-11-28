// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {WrappedSeal} from "../src/WrappedSeal.sol";

contract Deploy is Script {
    function run() external {
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        WrappedSeal seal = new WrappedSeal("qorechain-diana");
        vm.stopBroadcast();
        console.log("WrappedSeal", address(seal));
    }
}
