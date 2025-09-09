const { ethers } = require("ethers");

/**
 * 验证特定盐值对应的地址
 */
function verifyAddress() {
    const deployerAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
    const salt = "0x00000000000000000000000000000000000000000000000000000001a354c5df";
    
    // 18位精度的合约参数
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18,
        initialSupply: 1000000000,
        owner: deployerAddress
    };
    
    // 计算字节码哈希
    const constructorParams = ethers.AbiCoder.defaultAbiCoder().encode(
        ["string", "string", "uint8", "uint256", "address"],
        [
            contractParams.name,
            contractParams.symbol,
            contractParams.decimals,
            contractParams.initialSupply,
            contractParams.owner
        ]
    );
    
    const mockBytecode = ethers.concat([
        "0x608060405234801561001057600080fd5b50",
        constructorParams
    ]);
    
    const bytecodeHash = ethers.keccak256(mockBytecode);
    
    // 计算CREATE2地址
    const create2Inputs = [
        '0xff',
        deployerAddress,
        salt,
        bytecodeHash
    ];
    
    const sanitizedInputs = `0x${create2Inputs.map(i => i.slice(2)).join('')}`;
    const address = ethers.getAddress(`0x${ethers.keccak256(sanitizedInputs).slice(-40)}`);
    
    console.log(`🔍 验证地址计算结果:`);
    console.log(`   部署者: ${deployerAddress}`);
    console.log(`   盐值: ${salt}`);
    console.log(`   字节码哈希: ${bytecodeHash}`);
    console.log(`   计算地址: ${address}`);
    
    // 检查匹配度
    const addr = address.toLowerCase().slice(2);
    const hasPrefix = addr.startsWith("55d");
    const hasSuffix = addr.endsWith("7955");
    
    console.log(`   前3位匹配 (55d): ${hasPrefix ? '✅' : '❌'}`);
    console.log(`   后4位匹配 (7955): ${hasSuffix ? '✅' : '❌'}`);
    console.log(`   完美匹配: ${hasPrefix && hasSuffix ? '✅' : '❌'}`);
    
    return { address, hasPrefix, hasSuffix };
}

verifyAddress();
