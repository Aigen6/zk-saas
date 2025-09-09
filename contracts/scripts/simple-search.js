const { ethers } = require("hardhat");

async function main() {
    const deployerAddress = "0x9F537216EE9AC756DfD4b117B74870C8AcAaFE63"; // 当前部署账户
    
    // 合约参数
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18,
        initialSupply: 1000000000,
        owner: deployerAddress
    };

    console.log(`🚀 简单前缀搜索`);
    console.log(`🎯 目标: 前3位55d`);
    console.log(`🏭 部署者: ${deployerAddress}`);
    console.log(`📊 合约参数: ${JSON.stringify(contractParams)}`);
    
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
    console.log(`\n🔍 开始搜索...\n`);

    const maxAttempts = 500000; // 50万次尝试
    const targetPrefix = "55d";
    let found = [];
    const startTime = Date.now();
    
    for (let i = 0; i < maxAttempts; i++) {
        // 简单的盐值生成
        const saltValue = i + 1000000; // 从100万开始
        const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
        
        // 计算CREATE2地址
        const predictedAddress = ethers.getCreate2Address(
            deployerAddress,
            salt,
            bytecodeHash
        );
        
        // 检查前缀匹配
        const hasPrefix = predictedAddress.toLowerCase().startsWith(`0x${targetPrefix.toLowerCase()}`);
        
        if (hasPrefix) {
            const result = {
                address: predictedAddress,
                salt: salt,
                saltNumber: saltValue,
                attempt: i + 1
            };
            found.push(result);
            
            console.log(`🎯 找到匹配 (尝试 ${i + 1}):`);
            console.log(`   地址: ${predictedAddress}`);
            console.log(`   盐值: ${salt}`);
            console.log(`   盐值数字: ${saltValue}`);
            console.log(`   前缀匹配: ✅`);
            console.log(``);
            
            // 找到第一个就停止
            break;
        }
        
        // 显示进度
        if ((i + 1) % 50000 === 0) {
            const elapsed = (Date.now() - startTime) / 1000;
            const speed = Math.floor((i + 1) / elapsed);
            console.log(`⏳ 进度: ${(i + 1).toLocaleString()}/${maxAttempts.toLocaleString()} | 速度: ${speed.toLocaleString()}/秒`);
        }
    }
    
    const duration = (Date.now() - startTime) / 1000;
    
    console.log(`\n🏁 搜索完成！`);
    console.log(`⏱️  总耗时: ${duration.toFixed(2)}秒`);
    console.log(`🎯 找到匹配数量: ${found.length}`);
    
    if (found.length > 0) {
        const best = found[0];
        console.log(`\n🏆 可用结果:`);
        console.log(`   地址: ${best.address}`);
        console.log(`   盐值: ${best.salt}`);
        console.log(`   盐值数字: ${best.saltNumber}`);
        
        console.log(`\n✅ 可以使用这个地址部署！`);
        console.log(`🚀 部署参数:`);
        console.log(`   部署者: ${deployerAddress}`);
        console.log(`   盐值: ${best.salt}`);
        console.log(`   目标地址: ${best.address}`);
        console.log(`   合约参数: ${JSON.stringify(contractParams, null, 2)}`);
    } else {
        console.log(`\n❌ 未找到匹配的地址`);
        console.log(`💡 建议增加搜索范围`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
