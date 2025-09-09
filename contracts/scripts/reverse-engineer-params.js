const { ethers } = require("hardhat");

async function main() {
    const deployerAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
    const perfectSalt = "0x00000000000000000000000000000000000000000000000000000001a354c5df";
    const targetAddress = "0x55DdBEC5F7d1ED92Abd51DA325c999106a5A7955";

    console.log(`🔍 反向工程：寻找产生目标地址的合约参数`);
    console.log(`   目标地址: ${targetAddress}`);
    console.log(`   盐值: ${perfectSalt}`);
    console.log(`   部署者: ${deployerAddress}`);
    console.log(`\n`);

    // 测试不同的参数组合
    const testCases = [
        // 不同的owner地址
        {
            name: "Tether USDT",
            symbol: "USDT", 
            decimals: 6,
            initialSupply: 1000000000,
            owner: deployerAddress,
            description: "6位小数，部署者作为owner"
        },
        {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 18,
            initialSupply: 1000000000,
            owner: deployerAddress,
            description: "18位小数，部署者作为owner"
        },
        {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 6,
            initialSupply: 1000000000,
            owner: "0x0000000000000000000000000000000000000000",
            description: "6位小数，零地址作为owner"
        },
        {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 18,
            initialSupply: 1000000000,
            owner: "0x0000000000000000000000000000000000000000",
            description: "18位小数，零地址作为owner"
        },
        // 可能是之前搜索时用的假地址
        {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 6,
            initialSupply: 1000000000,
            owner: "0x1234567890123456789012345678901234567890",
            description: "6位小数，假地址作为owner"
        },
        {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 18,
            initialSupply: 1000000000,
            owner: "0x1234567890123456789012345678901234567890",
            description: "18位小数，假地址作为owner"
        }
    ];

    const TestUSDT = await ethers.getContractFactory("TestUSDT");

    for (let i = 0; i < testCases.length; i++) {
        const params = testCases[i];
        console.log(`📊 测试案例 ${i + 1}: ${params.description}`);
        
        const constructorArgs = [
            params.name,
            params.symbol,
            params.decimals,
            params.initialSupply,
            params.owner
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

        const matches = predictedAddress.toLowerCase() === targetAddress.toLowerCase();
        
        console.log(`   参数: ${JSON.stringify(params, null, 6)}`);
        console.log(`   字节码哈希: ${bytecodeHash}`);
        console.log(`   计算地址: ${predictedAddress}`);
        console.log(`   匹配结果: ${matches ? '🎉 完美匹配！' : '❌ 不匹配'}`);
        
        if (matches) {
            console.log(`\n✅ 找到了！使用以下参数可以部署到目标地址:`);
            console.log(`   名称: ${params.name}`);
            console.log(`   符号: ${params.symbol}`);
            console.log(`   小数位: ${params.decimals}`);
            console.log(`   初始供应量: ${params.initialSupply}`);
            console.log(`   所有者: ${params.owner}`);
            console.log(`   盐值: ${perfectSalt}`);
            console.log(`   部署者: ${deployerAddress}`);
            break;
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
