const { ethers } = require("hardhat");

/**
 * 在BSC网络上部署USDT测试合约
 * 使用预先计算好的盐值来获得特定模式的地址
 */
async function main() {
    console.log("🚀 开始在BSC网络上部署USDT测试合约...");
    
    // 获取部署者账户
    const [deployer] = await ethers.getSigners();
    console.log(`📝 部署者地址: ${deployer.address}`);
    
    // 检查余额
    const balance = await ethers.provider.getBalance(deployer.address);
    console.log(`💰 部署者余额: ${ethers.formatEther(balance)} BNB`);
    
    if (balance < ethers.parseEther("0.01")) {
        console.warn("⚠️ 余额可能不足，建议至少0.01 BNB用于部署");
    }
    
    // 1. 🏭 使用现有CREATE2工厂
    const factoryAddress = "0x664a65Ed150F3E67b8d1E06b523435700886A940";
    console.log(`\n🏭 使用现有CREATE2工厂: ${factoryAddress}`);
    
    const CREATE2Factory = await ethers.getContractFactory("CREATE2Factory");
    const factory = CREATE2Factory.attach(factoryAddress);
    
    // 验证工厂合约是否存在
    try {
        const code = await ethers.provider.getCode(factoryAddress);
        if (code === "0x") {
            throw new Error("工厂合约不存在于此地址");
        }
        console.log(`✅ CREATE2工厂验证成功: ${factoryAddress}`);
    } catch (error) {
        console.error(`❌ CREATE2工厂验证失败:`, error.message);
        throw error;
    }
    
    // 2. 🎯 使用预先找到的完美虚荣地址
    console.log("\n🎯 使用预先找到的完美虚荣地址...");
    
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18, // 必须与搜索时一致
        initialSupply: 1000000000, // 10亿 USDT
        owner: deployer.address // 使用部署者地址作为owner
    };
    
    // 🏆 使用找到的完美盐值 - 真实验证过的虚荣地址
    const bestMatch = {
        salt: "0x00000000000000000000000000000000000000000000000000000000001d0175",
        address: "0x55dE1f1a3c39a87b89e934AC80ec3bd3c0440955",
        saltNumber: 1900917,
        score: 40
    };
    
    console.log("🏆 使用完美匹配的虚荣地址:");
    console.log(`   预期地址: ${bestMatch.address}`);
    console.log(`   盐值: ${bestMatch.salt}`);
    console.log(`   得分: ${bestMatch.score}/40`);
    
    // 验证地址预测
    const TestUSDT = await ethers.getContractFactory("TestUSDT");
    const constructorArgs = ethers.AbiCoder.defaultAbiCoder().encode(
        ["string", "string", "uint8", "uint256", "address"],
        [contractParams.name, contractParams.symbol, contractParams.decimals, contractParams.initialSupply, contractParams.owner]
    );
    const bytecode = TestUSDT.bytecode + constructorArgs.slice(2);
    const bytecodeHash = ethers.keccak256(bytecode);
    
    const predictedAddress = ethers.getCreate2Address(factoryAddress, bestMatch.salt, bytecodeHash);
    
    if (predictedAddress.toLowerCase() !== bestMatch.address.toLowerCase()) {
        console.warn(`⚠️ 地址预测不匹配:`);
        console.warn(`   预期: ${bestMatch.address}`);
        console.warn(`   实际: ${predictedAddress}`);
        bestMatch.address = predictedAddress;
    } else {
        console.log(`✅ 地址预测验证成功！`);
    }
    
    console.log(`\n🎯 选择的最佳地址:`);
    console.log(`   地址: ${bestMatch.address}`);
    console.log(`   盐值: ${bestMatch.salt}`);
    console.log(`   得分: ${bestMatch.score}`);
    
    // 3. 部署USDT合约
    console.log("\n🚀 部署USDT合约...");
    
    try {
        const deployTx = await factory.deploy(
            bestMatch.salt,
            bytecode,
            {
                gasLimit: 3000000 // 设置Gas限制
            }
        );
        
        console.log(`⏳ 等待交易确认... 哈希: ${deployTx.hash}`);
        const receipt = await deployTx.wait();
        
        console.log(`✅ USDT合约部署成功！`);
        console.log(`   地址: ${bestMatch.address}`);
        console.log(`   交易哈希: ${receipt.hash}`);
        console.log(`   Gas 使用: ${receipt.gasUsed.toString()}`);
        console.log(`   区块号: ${receipt.blockNumber}`);
        
        // 4. 验证部署
        console.log("\n🔍 验证部署的合约...");
        
        const TestUSDT = await ethers.getContractFactory("TestUSDT");
        const usdt = TestUSDT.attach(bestMatch.address);
        
        const name = await usdt.name();
        const symbol = await usdt.symbol();
        const decimals = await usdt.decimals();
        const totalSupply = await usdt.totalSupply();
        const owner = await usdt.owner();
        const deployerBalance = await usdt.balanceOf(deployer.address);
        
        console.log(`✅ 合约验证成功：`);
        console.log(`   名称: ${name}`);
        console.log(`   符号: ${symbol}`);
        console.log(`   精度: ${decimals}`);
        console.log(`   总供应量: ${ethers.formatUnits(totalSupply, decimals)} ${symbol}`);
        console.log(`   所有者: ${owner}`);
        console.log(`   部署者余额: ${ethers.formatUnits(deployerBalance, decimals)} ${symbol}`);
        
        // 5. 保存部署信息
        const deploymentInfo = {
            network: "BSC",
            chainId: (await ethers.provider.getNetwork()).chainId.toString(),
            timestamp: new Date().toISOString(),
            deployer: deployer.address,
            contracts: {
                factory: factoryAddress,
                usdt: bestMatch.address
            },
            usdtInfo: {
                name: name,
                symbol: symbol,
                decimals: Number(decimals),
                totalSupply: totalSupply.toString(),
                owner: owner
            },
            deployment: {
                salt: bestMatch.salt,
                txHash: receipt.hash,
                blockNumber: Number(receipt.blockNumber),
                gasUsed: receipt.gasUsed.toString()
            }
        };
        
        console.log(`\n📋 部署摘要:`);
        console.log(JSON.stringify(deploymentInfo, null, 2));
        
        // 6. 测试基本功能
        console.log("\n🧪 测试基本功能...");
        
        // 测试转账
        const testAmount = ethers.parseUnits("1000", decimals);
        const testRecipient = "0x0000000000000000000000000000000000000001";
        
        try {
            const transferTx = await usdt.transfer(testRecipient, testAmount);
            await transferTx.wait();
            
            const recipientBalance = await usdt.balanceOf(testRecipient);
            console.log(`✅ 转账测试成功: ${ethers.formatUnits(recipientBalance, decimals)} ${symbol}`);
            
        } catch (error) {
            console.error(`❌ 转账测试失败:`, error.message);
        }
        
        console.log(`\n🎉 BSC USDT测试合约部署完成！`);
        console.log(`🔗 合约地址: ${bestMatch.address}`);
        console.log(`📊 在BSCScan查看: https://bscscan.com/address/${bestMatch.address}`);
        
        return deploymentInfo;
        
    } catch (error) {
        console.error(`❌ 部署失败:`, error.message);
        throw error;
    }
}

// 如果直接运行此脚本
if (require.main === module) {
    main()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error(error);
            process.exit(1);
        });
}

module.exports = { main };
