// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title CREATE2Factory
 * @dev 使用CREATE2部署合约到指定地址的工厂合约
 */
contract CREATE2Factory {
    event ContractDeployed(address indexed deployedAddress, bytes32 indexed salt);
    
    /**
     * @dev 使用CREATE2部署合约
     * @param salt 盐值
     * @param bytecode 合约字节码（包含构造函数参数）
     * @return deployedAddress 部署的合约地址
     */
    function deploy(bytes32 salt, bytes memory bytecode) external returns (address deployedAddress) {
        assembly {
            deployedAddress := create2(0, add(bytecode, 0x20), mload(bytecode), salt)
        }
        
        require(deployedAddress != address(0), "CREATE2Factory: deployment failed");
        
        emit ContractDeployed(deployedAddress, salt);
    }
    
    /**
     * @dev 预测CREATE2部署地址
     * @param deployer 部署者地址（工厂合约地址）
     * @param salt 盐值
     * @param bytecodeHash 字节码哈希
     * @return predictedAddress 预测的地址
     */
    function computeAddress(
        address deployer,
        bytes32 salt,
        bytes32 bytecodeHash
    ) external pure returns (address predictedAddress) {
        predictedAddress = address(
            uint160(
                uint256(
                    keccak256(
                        abi.encodePacked(
                            bytes1(0xff),
                            deployer,
                            salt,
                            bytecodeHash
                        )
                    )
                )
            )
        );
    }
}