const { ethers } = require("hardhat");

async function main() {
    const deployerAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
    
    // 之前搜索到的实际最佳结果（前缀匹配）
    const actualBestSalt = "0x0000000000000000000000000000000000000000000000000000000292edebfd";
    
    console.log(`🏆 验证我们实际搜索到的最佳结果:`);
    console.log(`   部署者: ${deployerAddress}`);
    console.log(`   盐值: ${actualBestSalt}`);
    console.log(`   盐值数字: 11055000573`);
    console.log(`\n`);

    // 使用搜索脚本中的确切参数
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18,
        initialSupply: 1000000000,
        owner: deployerAddress
    };

    console.log(`📊 合约参数:`);
    console.log(`   名称: ${contractParams.name}`);
    console.log(`   符号: ${contractParams.symbol}`);
    console.log(`   小数位: ${contractParams.decimals}`);
    console.log(`   初始供应量: ${contractParams.initialSupply}`);
    console.log(`   所有者: ${contractParams.owner}`);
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
    
    // 计算CREATE2地址
    const predictedAddress = ethers.getCreate2Address(
        deployerAddress,
        actualBestSalt,
        bytecodeHash
    );

    const hasPrefix = predictedAddress.toLowerCase().startsWith('0x55d');
    const hasSuffix = predictedAddress.toLowerCase().endsWith('7955');
    const score = (hasPrefix ? 20 : 0) + (hasSuffix ? 20 : 0);

    console.log(`\n🎯 计算结果:`);
    console.log(`   计算地址: ${predictedAddress}`);
    console.log(`   前3位匹配 (55d): ${hasPrefix ? '✅' : '❌'}`);
    console.log(`   后4位匹配 (7955): ${hasSuffix ? '✅' : '❌'}`);
    console.log(`   得分: ${score}/40`);
    
    if (hasPrefix) {
        console.log(`\n✅ 这是我们实际找到的最佳结果！`);
        console.log(`📍 可以部署的地址: ${predictedAddress}`);
        console.log(`🧂 使用的盐值: ${actualBestSalt}`);
        console.log(`\n💡 建议: 可以直接使用这个地址部署，虽然后缀不完全匹配，但前缀完美匹配！`);
        
        // 创建部署脚本
        console.log(`\n🚀 准备部署参数:`);
        console.log(`   部署者地址: ${deployerAddress}`);
        console.log(`   盐值: ${actualBestSalt}`);
        console.log(`   合约参数: ${JSON.stringify(contractParams, null, 2)}`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
