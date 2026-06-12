// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract DataIntegrityAnchor {
    mapping(bytes32 => uint256) private _anchors;
    address public owner;

    event RootAnchored(bytes32 indexed root, uint256 timestamp);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    constructor() {
        owner = msg.sender;
        emit OwnershipTransferred(address(0), msg.sender);
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    function anchorRoot(bytes32 root) external onlyOwner {
        require(_anchors[root] == 0, "Root already anchored");
        _anchors[root] = block.timestamp;
        emit RootAnchored(root, block.timestamp);
    }

    function getAnchor(bytes32 root) external view returns (uint256) {
        return _anchors[root];
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid new owner");
        address previousOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(previousOwner, newOwner);
    }
}
