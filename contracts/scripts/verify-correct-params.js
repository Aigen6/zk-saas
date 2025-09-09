const { ethers } = require("hardhat");

async function main() {
    const deployerAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
    const perfectSalt = "0x00000000000000000000000000000000000000000000000000000001a354c5df";
    const expectedAddress = "0x55DdBEC5F7d1ED92Abd51DA325c999106a5A7955";

    console.log(`🎯 验证完美匹配地址（使用搜索脚本中的参数）:`);
    console.log(`   期望地址: ${expectedAddress}`);
    console.log(`   盐值: ${perfectSalt}`);
    console.log(`   部署者: ${deployerAddress}`);
    console.log(`\n`);

    // 使用搜索脚本中的确切参数
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18, // 搜索脚本中使用的是18位小数
        initialSupply: 1000000000,
        owner: deployerAddress // 使用部署地址作为owner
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
        perfectSalt,
        bytecodeHash
    );

    const matches = predictedAddress.toLowerCase() === expectedAddress.toLowerCase();
    const hasPrefix = predictedAddress.toLowerCase().startsWith('0x55d');
    const hasSuffix = predictedAddress.toLowerCase().endsWith('7955');

    console.log(`\n🎯 计算结果:`);
    console.log(`   计算地址: ${predictedAddress}`);
    console.log(`   地址匹配: ${matches ? '🎉 完美匹配！' : '❌ 不匹配'}`);
    console.log(`   前3位匹配 (55d): ${hasPrefix ? '✅' : '❌'}`);
    console.log(`   后4位匹配 (7955): ${hasSuffix ? '✅' : '❌'}`);
    
    if (matches) {
        console.log(`\n✅ 确认！可以使用以下参数部署到完美地址:`);
        console.log(`   🏭 部署者地址: ${deployerAddress}`);
        console.log(`   🧂 盐值: ${perfectSalt}`);
        console.log(`   📍 目标地址: ${expectedAddress}`);
        console.log(`   💰 代币名称: ${contractParams.name}`);
        console.log(`   🏷️  代币符号: ${contractParams.symbol}`);
        console.log(`   🔢 小数位数: ${contractParams.decimals}`);
        console.log(`   📊 初始供应量: ${contractParams.initialSupply.toLocaleString()}`);
        console.log(`   👑 所有者: ${contractParams.owner}`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
