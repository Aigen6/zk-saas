const { ethers } = require("hardhat");

async function main() {
    const deployerAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
    
    // 之前找到的最佳匹配salt（前缀匹配55d）
    const bestSalts = [
        "0x0000000000000000000000000000000000000000000000000000000292edebfd", // 11055000573
        "0x000000000000000000000000000000000000000000000000000000069190feaf", // 其他找到的
        "0x00000000000000000000000000000000000000000000000000000003c37323fd"  // 其他找到的
    ];

    // 使用6位小数的合约参数
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 6, // 改回6位小数
        initialSupply: 1000000000,
        owner: deployerAddress
    };

    console.log(`🔍 验证6位小数合约的地址计算:`);
    console.log(`   部署者: ${deployerAddress}`);
    console.log(`   合约参数: ${JSON.stringify(contractParams, null, 2)}`);
    console.log(`\n`);

    // 获取合约工厂和字节码
    const TestUSDT = await ethers.getContractFactory("TestUSDT");
    const constructorArgs = [
        contractParams.name,
        contractParams.symbol,
        contractParams.decimals,
        contractParams.initialSupply,
        contractParams.owner
    ];
    
    const encodedConstructorArgs = ethers.AbiCoder.defaultAbiCoder().encode(
        ["string", "string", "uint8", "uint256", "address"],
        constructorArgs
    );
    
    const bytecode = TestUSDT.bytecode + encodedConstructorArgs.slice(2);
    const bytecodeHash = ethers.keccak256(bytecode);
    
    console.log(`🔧 字节码哈希: ${bytecodeHash}`);
    console.log(`\n`);

    const targetPrefix = "55d";
    const targetSuffix = "7955";
    
    let bestMatch = null;
    let bestScore = 0;

    for (let i = 0; i < bestSalts.length; i++) {
        const salt = bestSalts[i];
        
        // 计算CREATE2地址
        const predictedAddress = ethers.getCreate2Address(
            deployerAddress,
            salt,
            bytecodeHash
        );

        const hasPrefix = predictedAddress.toLowerCase().startsWith(`0x${targetPrefix.toLowerCase()}`);
        const hasSuffix = predictedAddress.toLowerCase().endsWith(targetSuffix.toLowerCase());
        const score = (hasPrefix ? 20 : 0) + (hasSuffix ? 20 : 0);

        console.log(`📍 Salt ${i + 1}: ${salt}`);
        console.log(`   计算地址: ${predictedAddress}`);
        console.log(`   前3位匹配 (${targetPrefix}): ${hasPrefix ? '✅' : '❌'}`);
        console.log(`   后4位匹配 (${targetSuffix}): ${hasSuffix ? '✅' : '❌'}`);
        console.log(`   得分: ${score}/40`);
        
        if (score > bestScore) {
            bestScore = score;
            bestMatch = {
                salt,
                address: predictedAddress,
                hasPrefix,
                hasSuffix,
                score
            };
        }
        console.log(`\n`);
    }

    if (bestMatch) {
        console.log(`🏆 最佳匹配结果:`);
        console.log(`   地址: ${bestMatch.address}`);
        console.log(`   盐值: ${bestMatch.salt}`);
        console.log(`   得分: ${bestMatch.score}/40`);
        console.log(`   前缀匹配: ${bestMatch.hasPrefix ? '✅' : '❌'}`);
        console.log(`   后缀匹配: ${bestMatch.hasSuffix ? '✅' : '❌'}`);
        
        if (bestMatch.score >= 20) {
            console.log(`\n✅ 找到可用的地址，可以进行部署！`);
        }
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
