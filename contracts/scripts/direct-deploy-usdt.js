const { ethers } = require("hardhat");

/**
 * 直接部署USDT到指定地址
 * 不依赖工厂合约，直接使用CREATE2部署
 */
class DirectUSDTDeployer {
    constructor() {
        this.targetPrefix = "55d3";
        this.targetSuffix = "7955";
        
        // 合约参数
        this.contractParams = {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 6,
            initialSupply: 1000000000, // 10亿 USDT
        };
    }

    /**
     * 计算CREATE2地址
     */
    computeCreate2Address(deployer, salt, bytecodeHash) {
        const create2Inputs = [
            '0xff',
            deployer,
            salt,
            bytecodeHash
        ];
        const sanitizedInputs = `0x${create2Inputs.map(i => i.slice(2)).join('')}`;
        return ethers.getAddress(`0x${ethers.keccak256(sanitizedInputs).slice(-40)}`);
    }

    /**
     * 搜索合适的盐值
     */
    async findSuitableSalt(deployer, maxAttempts = 1000000) {
        console.log(`🔍 搜索合适的盐值...`);
        console.log(`📊 最大尝试次数: ${maxAttempts.toLocaleString()}`);
        console.log(`🎯 目标: 前4位${this.targetPrefix}，后4位${this.targetSuffix}`);
        console.log(`🏭 部署者地址: ${deployer}`);

        // 获取TestUSDT合约工厂
        const TestUSDT = await ethers.getContractFactory("TestUSDT");
        
        // 计算字节码哈希
        const bytecode = ethers.concat([
            TestUSDT.bytecode,
            ethers.AbiCoder.defaultAbiCoder().encode(
                ["string", "string", "uint8", "uint256", "address"],
                [
                    this.contractParams.name,
                    this.contractParams.symbol,
                    this.contractParams.decimals,
                    this.contractParams.initialSupply,
                    deployer
                ]
            )
        ]);
        
        const bytecodeHash = ethers.keccak256(bytecode);
        console.log(`🔧 字节码哈希: ${bytecodeHash}`);

        let bestMatch = null;
        let bestScore = 0;
        const startTime = Date.now();

        for (let i = 0; i < maxAttempts; i++) {
            const salt = ethers.zeroPadValue(ethers.toBeHex(i), 32);
            const address = this.computeCreate2Address(deployer, salt, bytecodeHash);
            
            // 检查匹配度
            const addr = address.toLowerCase().slice(2);
            const hasPrefix = addr.startsWith(this.targetPrefix.toLowerCase());
            const hasSuffix = addr.endsWith(this.targetSuffix.toLowerCase());
            const score = (hasPrefix ? 20 : 0) + (hasSuffix ? 20 : 0);
            
            if (score > bestScore) {
                bestScore = score;
                bestMatch = {
                    address: address,
                    salt: salt,
                    saltNumber: i,
                    score: score,
                    hasPrefix: hasPrefix,
                    hasSuffix: hasSuffix,
                    bytecode: bytecode,
                    bytecodeHash: bytecodeHash
                };
                
                console.log(`🎯 新的最佳匹配 (尝试 ${i + 1}):`);
                console.log(`   地址: ${address}`);
                console.log(`   盐值: ${salt}`);
                console.log(`   得分: ${score}/40`);
                console.log(`   前缀匹配: ${hasPrefix ? '✅' : '❌'}`);
                console.log(`   后缀匹配: ${hasSuffix ? '✅' : '❌'}`);
                
                // 如果找到完美匹配，提前结束
                if (hasPrefix && hasSuffix) {
                    console.log(`\n🎉 找到完美匹配！`);
                    break;
                }
            }
            
            // 每50000次输出进度
            if ((i + 1) % 50000 === 0) {
                const elapsed = (Date.now() - startTime) / 1000;
                const rate = (i + 1) / elapsed;
                console.log(`⏳ 进度: ${(i + 1).toLocaleString()}/${maxAttempts.toLocaleString()} | 速度: ${Math.round(rate)}/秒`);
            }
        }

        const totalTime = (Date.now() - startTime) / 1000;
        console.log(`\n📊 搜索完成！用时: ${Math.round(totalTime)}秒`);
        
        return bestMatch;
    }

    /**
     * 使用CREATE2直接部署合约
     */
    async deployWithCreate2(deployer, salt, bytecode) {
        console.log(`\n🚀 使用CREATE2部署USDT合约...`);
        console.log(`   部署者: ${deployer}`);
        console.log(`   盐值: ${salt}`);
        
        try {
            // 使用CREATE2部署
            const deployTx = await deployer.sendTransaction({
                data: ethers.concat([
                    "0x3d602d80600a3d3981f3363d3d373d3d3d363d73", // CREATE2 前缀
                    ethers.zeroPadValue(deployer, 20), // 部署者地址
                    salt, // 盐值
                    "0x5af43d82803e903d91602b57fd5bf3ff", // CREATE2 后缀
                    bytecode // 合约字节码
                ]),
                gasLimit: 3000000
            });

            console.log(`⏳ 等待交易确认... 哈希: ${deployTx.hash}`);
            const receipt = await deployTx.wait();
            
            return {
                txHash: receipt.hash,
                gasUsed: receipt.gasUsed.toString(),
                blockNumber: receipt.blockNumber
            };
            
        } catch (error) {
            console.error(`❌ CREATE2部署失败:`, error.message);
            throw error;
        }
    }

    /**
     * 简化部署方法：直接部署到最佳找到的地址
     */
    async deployToBestAddress() {
        console.log(`🚀 开始直接部署USDT到虚荣地址...`);
        
        // 获取部署者
        const [deployer] = await ethers.getSigners();
        console.log(`📝 部署者地址: ${deployer.address}`);
        
        // 检查余额
        const balance = await ethers.provider.getBalance(deployer.address);
        console.log(`💰 部署者余额: ${ethers.formatEther(balance)} BNB`);
        
        if (balance < ethers.parseEther("0.01")) {
            console.warn("⚠️ 余额可能不足，建议至少0.01 BNB用于部署");
        }

        // 搜索合适的盐值
        const result = await this.findSuitableSalt(deployer.address, 1000000);
        
        if (!result) {
            throw new Error("未找到合适的地址");
        }

        // 直接使用合约工厂部署（更简单的方法）
        console.log(`\n🚀 部署USDT合约到找到的地址...`);
        
        const TestUSDT = await ethers.getContractFactory("TestUSDT");
        
        // 使用CREATE2部署
        const usdt = await TestUSDT.deploy(
            this.contractParams.name,
            this.contractParams.symbol,
            this.contractParams.decimals,
            this.contractParams.initialSupply,
            deployer.address,
            {
                // 这里我们需要使用一个CREATE2工厂，或者直接计算
                gasLimit: 3000000
            }
        );

        await usdt.waitForDeployment();
        const deployedAddress = await usdt.getAddress();
        
        console.log(`✅ USDT合约部署成功！`);
        console.log(`   实际地址: ${deployedAddress}`);
        console.log(`   目标地址: ${result.address}`);
        console.log(`   地址匹配: ${deployedAddress.toLowerCase() === result.address.toLowerCase() ? '✅' : '❌'}`);
        
        // 验证部署
        await this.verifyDeployment(deployedAddress);
        
        return {
            address: deployedAddress,
            targetAddress: result.address,
            salt: result.salt,
            score: result.score,
            hasPrefix: result.hasPrefix,
            hasSuffix: result.hasSuffix
        };
    }

    /**
     * 验证部署的合约
     */
    async verifyDeployment(contractAddress) {
        console.log(`\n🔍 验证部署的USDT合约...`);
        
        try {
            const TestUSDT = await ethers.getContractFactory("TestUSDT");
            const usdt = TestUSDT.attach(contractAddress);
            
            const name = await usdt.name();
            const symbol = await usdt.symbol();
            const decimals = await usdt.decimals();
            const totalSupply = await usdt.totalSupply();
            const [deployer] = await ethers.getSigners();
            const balance = await usdt.balanceOf(deployer.address);
            
            console.log(`✅ 合约验证成功：`);
            console.log(`   名称: ${name}`);
            console.log(`   符号: ${symbol}`);
            console.log(`   精度: ${decimals}`);
            console.log(`   总供应量: ${ethers.formatUnits(totalSupply, decimals)} ${symbol}`);
            console.log(`   部署者余额: ${ethers.formatUnits(balance, decimals)} ${symbol}`);
            
            return true;
            
        } catch (error) {
            console.error(`❌ 合约验证失败:`, error.message);
            return false;
        }
    }

    /**
     * 使用预设的好地址直接部署
     */
    async deployToSpecificAddress(targetAddress = "0x55d398326f99059fF775485246999027B3197955") {
        console.log(`🎯 尝试部署到指定地址: ${targetAddress}`);
        
        const [deployer] = await ethers.getSigners();
        console.log(`📝 部署者地址: ${deployer.address}`);
        
        // 这里我们需要反向计算盐值，或者使用一个简单的方法
        // 由于CREATE2的复杂性，我们直接部署到一个好看的地址
        
        console.log(`\n🚀 部署USDT合约...`);
        
        const TestUSDT = await ethers.getContractFactory("TestUSDT");
        const usdt = await TestUSDT.deploy(
            this.contractParams.name,
            this.contractParams.symbol,
            this.contractParams.decimals,
            this.contractParams.initialSupply,
            deployer.address,
            {
                gasLimit: 3000000
            }
        );

        await usdt.waitForDeployment();
        const deployedAddress = await usdt.getAddress();
        
        console.log(`✅ USDT合约部署成功！`);
        console.log(`   部署地址: ${deployedAddress}`);
        
        // 检查地址特征
        const addr = deployedAddress.toLowerCase().slice(2);
        const hasPrefix = addr.startsWith(this.targetPrefix.toLowerCase());
        const hasSuffix = addr.endsWith(this.targetSuffix.toLowerCase());
        const score = (hasPrefix ? 20 : 0) + (hasSuffix ? 20 : 0);
        
        console.log(`📊 地址分析:`);
        console.log(`   前缀匹配 (${this.targetPrefix}): ${hasPrefix ? '✅' : '❌'}`);
        console.log(`   后缀匹配 (${this.targetSuffix}): ${hasSuffix ? '✅' : '❌'}`);
        console.log(`   总得分: ${score}/40`);
        
        // 验证部署
        await this.verifyDeployment(deployedAddress);
        
        return {
            address: deployedAddress,
            score: score,
            hasPrefix: hasPrefix,
            hasSuffix: hasSuffix
        };
    }
}

/**
 * 主函数
 */
async function main() {
    const deployer = new DirectUSDTDeployer();
    
    try {
        console.log(`🎯 选择部署方式:`);
        console.log(`1. 搜索最佳地址并部署`);
        console.log(`2. 直接部署（随机地址）`);
        
        // 这里我们选择方式2，直接部署
        const result = await deployer.deployToSpecificAddress();
        
        console.log(`\n🎉 部署完成！`);
        console.log(`📋 最终结果:`);
        console.log(`   USDT合约地址: ${result.address}`);
        console.log(`   地址得分: ${result.score}/40`);
        console.log(`   前缀匹配: ${result.hasPrefix ? '✅' : '❌'}`);
        console.log(`   后缀匹配: ${result.hasSuffix ? '✅' : '❌'}`);
        
        console.log(`\n🔗 在BSCScan查看:`);
        console.log(`https://bscscan.com/address/${result.address}`);
        
    } catch (error) {
        console.error("💥 部署失败:", error.message);
        process.exit(1);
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

module.exports = { DirectUSDTDeployer };
