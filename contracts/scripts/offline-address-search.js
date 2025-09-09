const { ethers } = require("ethers");

/**
 * 离线虚荣地址搜索脚本
 * 使用CREATE2预测地址，寻找以0x55d3开头、7955结尾的地址
 */
class OfflineVanitySearch {
    constructor() {
        this.targetPrefix = "55d3";
        this.targetSuffix = "7955";
        this.maxAttempts = 1000000; // 增加到100万次尝试
        
        // 模拟的工厂地址（用于计算）
        this.factoryAddress = "0x1234567890123456789012345678901234567890";
        
        // 合约参数
        this.contractParams = {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 6,
            initialSupply: 1000000000,
            owner: "0x0000000000000000000000000000000000000001"
        };
    }

    /**
     * 计算CREATE2地址
     */
    computeCreate2Address(salt, bytecodeHash, deployer) {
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
     * 获取合约字节码哈希
     */
    getContractBytecodeHash() {
        // 这里我们使用一个模拟的字节码哈希
        // 在实际部署中，这应该是编译后的合约字节码的哈希
        const mockBytecode = ethers.concat([
            "0x608060405234801561001057600080fd5b50", // 简化的构造函数字节码
            ethers.AbiCoder.defaultAbiCoder().encode(
                ["string", "string", "uint8", "uint256", "address"],
                [
                    this.contractParams.name,
                    this.contractParams.symbol,
                    this.contractParams.decimals,
                    this.contractParams.initialSupply,
                    this.contractParams.owner
                ]
            )
        ]);
        
        return ethers.keccak256(mockBytecode);
    }

    /**
     * 检查地址是否匹配目标模式
     */
    isMatchingAddress(address) {
        const addr = address.toLowerCase().slice(2);
        const hasPrefix = addr.startsWith(this.targetPrefix.toLowerCase());
        const hasSuffix = addr.endsWith(this.targetSuffix.toLowerCase());
        
        return { hasPrefix, hasSuffix, score: (hasPrefix ? 20 : 0) + (hasSuffix ? 20 : 0) };
    }

    /**
     * 搜索虚荣地址
     */
    async searchVanityAddress() {
        console.log(`🎯 开始离线搜索地址模式: 0x${this.targetPrefix}...${this.targetSuffix}`);
        console.log(`📊 最大尝试次数: ${this.maxAttempts.toLocaleString()}`);
        console.log(`🎯 目标: 前4位是${this.targetPrefix}，后4位是${this.targetSuffix}`);
        
        const bytecodeHash = this.getContractBytecodeHash();
        console.log(`🔧 字节码哈希: ${bytecodeHash}`);
        
        let bestMatch = null;
        let bestScore = 0;
        const startTime = Date.now();
        
        for (let i = 0; i < this.maxAttempts; i++) {
            // 生成盐值
            const salt = ethers.zeroPadValue(ethers.toBeHex(i), 32);
            
            // 计算地址
            const address = this.computeCreate2Address(salt, bytecodeHash, this.factoryAddress);
            
            // 检查匹配度
            const match = this.isMatchingAddress(address);
            
            if (match.score > bestScore) {
                bestScore = match.score;
                bestMatch = {
                    address: address,
                    salt: salt,
                    saltNumber: i,
                    score: match.score,
                    hasPrefix: match.hasPrefix,
                    hasSuffix: match.hasSuffix
                };
                
                console.log(`🎯 新的最佳匹配 (尝试 ${i + 1}):`);
                console.log(`   地址: ${address}`);
                console.log(`   盐值: ${salt}`);
                console.log(`   得分: ${match.score}/40`);
                console.log(`   前缀匹配: ${match.hasPrefix ? '✅' : '❌'}`);
                console.log(`   后缀匹配: ${match.hasSuffix ? '✅' : '❌'}`);
                
                // 如果找到完美匹配（前缀和后缀都匹配），提前结束
                if (match.hasPrefix && match.hasSuffix) {
                    console.log(`\n🎉 找到完美匹配！前4位和后4位都符合要求！`);
                    break;
                }
            }
            
            // 每10000次输出进度
            if ((i + 1) % 10000 === 0) {
                const elapsed = (Date.now() - startTime) / 1000;
                const rate = (i + 1) / elapsed;
                console.log(`⏳ 进度: ${(i + 1).toLocaleString()}/${this.maxAttempts.toLocaleString()} | 速度: ${Math.round(rate)}/秒`);
            }
        }
        
        const totalTime = (Date.now() - startTime) / 1000;
        
        console.log(`\n📊 搜索完成！`);
        console.log(`   总用时: ${Math.round(totalTime)}秒`);
        console.log(`   平均速度: ${Math.round(this.maxAttempts / totalTime)}/秒`);
        
        if (bestMatch) {
            console.log(`\n🏆 最佳结果:`);
            console.log(`   地址: ${bestMatch.address}`);
            console.log(`   盐值: ${bestMatch.salt}`);
            console.log(`   盐值数字: ${bestMatch.saltNumber}`);
            console.log(`   得分: ${bestMatch.score}/40`);
            console.log(`   前缀匹配 (0x${this.targetPrefix}): ${bestMatch.hasPrefix ? '✅' : '❌'}`);
            console.log(`   后缀匹配 (${this.targetSuffix}): ${bestMatch.hasSuffix ? '✅' : '❌'}`);
            
            return bestMatch;
        } else {
            console.log(`\n❌ 未找到任何匹配`);
            return null;
        }
    }

    /**
     * 生成部署信息
     */
    generateDeploymentInfo(result) {
        if (!result) {
            console.log("❌ 没有搜索结果");
            return;
        }

        console.log(`\n📋 部署信息:`);
        console.log(`{`);
        console.log(`  "targetAddress": "${result.address}",`);
        console.log(`  "salt": "${result.salt}",`);
        console.log(`  "saltNumber": ${result.saltNumber},`);
        console.log(`  "contractParams": {`);
        console.log(`    "name": "${this.contractParams.name}",`);
        console.log(`    "symbol": "${this.contractParams.symbol}",`);
        console.log(`    "decimals": ${this.contractParams.decimals},`);
        console.log(`    "initialSupply": ${this.contractParams.initialSupply},`);
        console.log(`    "owner": "YOUR_WALLET_ADDRESS"`);
        console.log(`  },`);
        console.log(`  "factoryAddress": "DEPLOYED_FACTORY_ADDRESS",`);
        console.log(`  "score": ${result.score},`);
        console.log(`  "prefixMatch": ${result.hasPrefix},`);
        console.log(`  "suffixMatch": ${result.hasSuffix}`);
        console.log(`}`);

        console.log(`\n🚀 部署命令示例:`);
        console.log(`npx hardhat run scripts/deploy-usdt-bsc.js --network bsc`);
    }
}

/**
 * 主函数
 */
async function main() {
    const searcher = new OfflineVanitySearch();
    
    try {
        const result = await searcher.searchVanityAddress();
        searcher.generateDeploymentInfo(result);
        
    } catch (error) {
        console.error("💥 搜索失败:", error.message);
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

module.exports = { OfflineVanitySearch };
