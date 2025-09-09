const { ethers } = require("hardhat");

async function main() {
    const deployerAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
    const perfectSalt = "0x00000000000000000000000000000000000000000000000000000001a354c5df";
    const targetAddress = "0x55DdBEC5F7d1ED92Abd51DA325c999106a5A7955";

    console.log(`🔍 寻找产生完美地址的确切参数`);
    console.log(`   目标地址: ${targetAddress}`);
    console.log(`   盐值: ${perfectSalt}`);
    console.log(`   部署者: ${deployerAddress}`);
    console.log(`\n`);

    // 测试更多参数组合
    const testCases = [
        // 不同的初始供应量
        { name: "Tether USDT", symbol: "USDT", decimals: 18, initialSupply: 1000000000, owner: deployerAddress },
        { name: "Tether USDT", symbol: "USDT", decimals: 18, initialSupply: 1000000, owner: deployerAddress },
        { name: "Tether USDT", symbol: "USDT", decimals: 18, initialSupply: 100000000, owner: deployerAddress },
        { name: "Tether USDT", symbol: "USDT", decimals: 18, initialSupply: 0, owner: deployerAddress },
        
        // 6位小数的各种组合
        { name: "Tether USDT", symbol: "USDT", decimals: 6, initialSupply: 1000000000, owner: deployerAddress },
        { name: "Tether USDT", symbol: "USDT", decimals: 6, initialSupply: 1000000, owner: deployerAddress },
        { name: "Tether USDT", symbol: "USDT", decimals: 6, initialSupply: 100000000, owner: deployerAddress },
        { name: "Tether USDT", symbol: "USDT", decimals: 6, initialSupply: 0, owner: deployerAddress },
        
        // 不同的名称和符号
        { name: "Test USDT", symbol: "USDT", decimals: 18, initialSupply: 1000000000, owner: deployerAddress },
        { name: "USDT", symbol: "USDT", decimals: 18, initialSupply: 1000000000, owner: deployerAddress },
        { name: "Tether USD", symbol: "USDT", decimals: 18, initialSupply: 1000000000, owner: deployerAddress },
        
        // 可能的owner地址变化
        { name: "Tether USDT", symbol: "USDT", decimals: 18, initialSupply: 1000000000, owner: "0x0000000000000000000000000000000000000001" },
        { name: "Tether USDT", symbol: "USDT", decimals: 18, initialSupply: 1000000000, owner: "0x1111111111111111111111111111111111111111" },
        
        // 可能搜索时用的默认值
        { name: "Tether USDT", symbol: "USDT", decimals: 18, initialSupply: 1000000000, owner: "0x1234567890123456789012345678901234567890" },
    ];

    const TestUSDT = await ethers.getContractFactory("TestUSDT");

    for (let i = 0; i < testCases.length; i++) {
        const params = testCases[i];
        
        const constructorArgs = [
            params.name,
            params.symbol,
            params.decimals,
            params.initialSupply,
            params.owner
        ];
        
        try {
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
            
            if (matches) {
                console.log(`🎉 找到了！完美匹配的参数:`);
                console.log(`   名称: "${params.name}"`);
                console.log(`   符号: "${params.symbol}"`);
                console.log(`   小数位: ${params.decimals}`);
                console.log(`   初始供应量: ${params.initialSupply}`);
                console.log(`   所有者: ${params.owner}`);
                console.log(`   字节码哈希: ${bytecodeHash}`);
                console.log(`   计算地址: ${predictedAddress}`);
                console.log(`\n✅ 可以使用这些参数部署！`);
                return;
            } else {
                // 只显示前几个不匹配的结果，避免输出太多
                if (i < 3) {
                    console.log(`❌ 测试 ${i + 1}: ${JSON.stringify(params)}`);
                    console.log(`   计算地址: ${predictedAddress}`);
                    console.log(`   字节码哈希: ${bytecodeHash}`);
                    console.log(``);
                }
            }
        } catch (error) {
            console.log(`⚠️  测试 ${i + 1} 出错: ${error.message}`);
        }
    }
    
    console.log(`❌ 在所有测试案例中都没有找到匹配的参数组合`);
    console.log(`💡 可能需要检查:`);
    console.log(`   1. 部署者地址是否完全正确`);
    console.log(`   2. 盐值是否完全正确`);
    console.log(`   3. 目标地址是否完全正确`);
    console.log(`   4. 合约代码是否与搜索时使用的完全一致`);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
