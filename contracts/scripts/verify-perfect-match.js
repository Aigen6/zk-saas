const { ethers } = require("hardhat");

async function main() {
    const deployerAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
    const perfectSalt = "0x00000000000000000000000000000000000000000000000000000001a354c5df";
    const expectedAddress = "0x55DdBEC5F7d1ED92Abd51DA325c999106a5A7955";

    console.log(`🎯 验证完美匹配地址:`);
    console.log(`   期望地址: ${expectedAddress}`);
    console.log(`   盐值: ${perfectSalt}`);
    console.log(`   盐值数字: 7035209183`);
    console.log(`   部署者: ${deployerAddress}`);
    console.log(`\n`);

    // 测试不同的小数位数
    const decimalsToTest = [6, 18];
    
    for (const decimals of decimalsToTest) {
        console.log(`📊 测试 ${decimals} 位小数:`);
        
        const contractParams = {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: decimals,
            initialSupply: 1000000000,
            owner: deployerAddress
        };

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
        
        // 计算CREATE2地址
        const predictedAddress = ethers.getCreate2Address(
            deployerAddress,
            perfectSalt,
            bytecodeHash
        );

        const matches = predictedAddress.toLowerCase() === expectedAddress.toLowerCase();
        const hasPrefix = predictedAddress.toLowerCase().startsWith('0x55d');
        const hasSuffix = predictedAddress.toLowerCase().endsWith('7955');

        console.log(`   字节码哈希: ${bytecodeHash}`);
        console.log(`   计算地址: ${predictedAddress}`);
        console.log(`   地址匹配: ${matches ? '✅' : '❌'}`);
        console.log(`   前3位匹配 (55d): ${hasPrefix ? '✅' : '❌'}`);
        console.log(`   后4位匹配 (7955): ${hasSuffix ? '✅' : '❌'}`);
        
        if (matches) {
            console.log(`🎉 完美！${decimals}位小数可以使用这个salt部署！`);
        }
        console.log(`\n`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
