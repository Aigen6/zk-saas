const { ethers } = require("hardhat");

/**
 * 寻找虚荣地址的脚本
 * 目标：找到以0x55d3开头、7955结尾的地址
 */
class VanityAddressFinder {
    constructor() {
        this.factory = null;
        this.targetPrefix = "55d3";  // 去掉0x前缀
        this.targetSuffix = "7955";
        this.maxAttempts = 1000000;  // 最大尝试次数
        this.batchSize = 1000;       // 批量处理大小
    }

    async initialize() {
        console.log("🔍 初始化虚荣地址搜索器...");
        
        // 部署CREATE2Factory
        const CREATE2Factory = await ethers.getContractFactory("CREATE2Factory");
        this.factory = await CREATE2Factory.deploy();
        await this.factory.waitForDeployment();
        
        const factoryAddress = await this.factory.getAddress();
        console.log(`✅ CREATE2Factory 部署成功: ${factoryAddress}`);
        
        return factoryAddress;
    }

    /**
     * 检查地址是否匹配目标模式
     */
    isMatchingAddress(address) {
        const addr = address.toLowerCase().slice(2); // 去掉0x前缀
        const hasPrefix = addr.startsWith(this.targetPrefix.toLowerCase());
        const hasSuffix = addr.endsWith(this.targetSuffix.toLowerCase());
        
        return hasPrefix && hasSuffix;
    }

    /**
     * 搜索匹配的地址
     */
    async findVanityAddress() {
        console.log(`🎯 开始搜索地址模式: 0x${this.targetPrefix}...${this.targetSuffix}`);
        console.log(`📊 最大尝试次数: ${this.maxAttempts.toLocaleString()}`);
        
        const contractParams = {
            name: "Tether USDT",
            symbol: "USDT", 
            decimals: 6,
            initialSupply: 1000000000, // 10亿 USDT
            owner: "0x0000000000000000000000000000000000000001" // 临时地址
        };

        let attempts = 0;
        let found = false;
        let matchingSalt = null;
        let matchingAddress = null;

        const startTime = Date.now();

        while (attempts < this.maxAttempts && !found) {
            // 批量预测地址
            const saltStart = attempts;
            const count = Math.min(this.batchSize, this.maxAttempts - attempts);
            
            try {
                const result = await this.factory.batchPredictAddresses(
                    saltStart,
                    count,
                    contractParams.name,
                    contractParams.symbol,
                    contractParams.decimals,
                    contractParams.initialSupply,
                    contractParams.owner
                );
                
                const [addresses, salts] = result;
                
                // 检查每个地址
                for (let i = 0; i < addresses.length; i++) {
                    const address = addresses[i];
                    const salt = salts[i];
                    
                    if (this.isMatchingAddress(address)) {
                        found = true;
                        matchingSalt = salt;
                        matchingAddress = address;
                        console.log(`\n🎉 找到匹配地址！`);
                        console.log(`   地址: ${address}`);
                        console.log(`   盐值: ${salt}`);
                        console.log(`   尝试次数: ${attempts + i + 1}`);
                        break;
                    }
                }
                
                attempts += count;
                
                // 每10000次尝试输出一次进度
                if (attempts % 10000 === 0) {
                    const elapsed = (Date.now() - startTime) / 1000;
                    const rate = attempts / elapsed;
                    console.log(`⏳ 已尝试: ${attempts.toLocaleString()} | 速度: ${Math.round(rate)}/秒 | 用时: ${Math.round(elapsed)}秒`);
                }
                
            } catch (error) {
                console.error(`❌ 批量预测失败 (尝试 ${attempts}):`, error.message);
                attempts += count;
            }
        }

        const totalTime = (Date.now() - startTime) / 1000;
        
        if (found) {
            console.log(`\n✅ 搜索完成！`);
            console.log(`   总尝试次数: ${attempts.toLocaleString()}`);
            console.log(`   总用时: ${Math.round(totalTime)}秒`);
            console.log(`   平均速度: ${Math.round(attempts / totalTime)}/秒`);
            
            return {
                address: matchingAddress,
                salt: matchingSalt,
                attempts: attempts,
                timeUsed: totalTime,
                contractParams: contractParams
            };
        } else {
            console.log(`\n❌ 未找到匹配地址`);
            console.log(`   已尝试: ${attempts.toLocaleString()} 次`);
            console.log(`   用时: ${Math.round(totalTime)}秒`);
            return null;
        }
    }

    /**
     * 部署找到的合约
     */
    async deployFoundContract(result) {
        if (!result) {
            throw new Error("没有找到匹配的地址");
        }

        console.log(`\n🚀 部署USDT合约到找到的地址...`);
        
        const { salt, contractParams, address } = result;
        
        // 使用真实的部署者地址
        const [deployer] = await ethers.getSigners();
        const realParams = {
            ...contractParams,
            owner: deployer.address
        };
        
        try {
            const tx = await this.factory.deployUSDT(
                salt,
                realParams.name,
                realParams.symbol,
                realParams.decimals,
                realParams.initialSupply,
                realParams.owner
            );
            
            const receipt = await tx.wait();
            console.log(`✅ 合约部署成功！`);
            console.log(`   地址: ${address}`);
            console.log(`   交易哈希: ${receipt.hash}`);
            console.log(`   Gas 使用: ${receipt.gasUsed.toString()}`);
            
            // 验证部署
            const isDeployed = await this.factory.isDeployed(address);
            console.log(`   部署验证: ${isDeployed ? '✅ 成功' : '❌ 失败'}`);
            
            return {
                address: address,
                txHash: receipt.hash,
                gasUsed: receipt.gasUsed.toString(),
                contractParams: realParams
            };
            
        } catch (error) {
            console.error(`❌ 部署失败:`, error.message);
            throw error;
        }
    }

    /**
     * 验证部署的合约
     */
    async verifyDeployedContract(contractAddress) {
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
}

/**
 * 主函数
 */
async function main() {
    const finder = new VanityAddressFinder();
    
    try {
        // 初始化
        await finder.initialize();
        
        // 搜索虚荣地址
        const result = await finder.findVanityAddress();
        
        if (result) {
            // 部署合约
            const deployResult = await finder.deployFoundContract(result);
            
            // 验证合约
            await finder.verifyDeployedContract(deployResult.address);
            
            console.log(`\n🎉 任务完成！`);
            console.log(`📋 最终结果：`);
            console.log(`   USDT合约地址: ${deployResult.address}`);
            console.log(`   交易哈希: ${deployResult.txHash}`);
            console.log(`   使用的盐值: ${result.salt}`);
            console.log(`   搜索尝试次数: ${result.attempts.toLocaleString()}`);
            console.log(`   搜索用时: ${Math.round(result.timeUsed)}秒`);
            
        } else {
            console.log(`\n❌ 未能找到匹配的地址模式`);
            console.log(`💡 建议：`);
            console.log(`   1. 增加最大尝试次数`);
            console.log(`   2. 调整目标模式（减少字符数）`);
            console.log(`   3. 使用更强大的硬件进行搜索`);
        }
        
    } catch (error) {
        console.error("💥 执行失败:", error.message);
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

module.exports = { VanityAddressFinder };
