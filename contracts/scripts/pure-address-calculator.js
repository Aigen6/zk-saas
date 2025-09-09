const { ethers } = require("ethers");

/**
 * 纯地址计算器 - 完全离线计算CREATE2地址
 * 不需要网络连接，纯数学计算
 */
class PureAddressCalculator {
    constructor() {
        this.targetPrefix = "55d";   // 前3字节
        this.targetSuffix = "7955"; // 后4字节
        
        // 部署参数
        this.deployerAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
        
        // 合约参数
        this.contractParams = {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 6,
            initialSupply: 1000000000,
            owner: this.deployerAddress
        };
        
        // 预计算字节码哈希
        this.bytecodeHash = this.calculateBytecodeHash();
        
        console.log(`🔧 计算器初始化完成`);
        console.log(`   部署者地址: ${this.deployerAddress}`);
        console.log(`   字节码哈希: ${this.bytecodeHash}`);
        console.log(`   目标前缀: ${this.targetPrefix}`);
        console.log(`   目标后缀: ${this.targetSuffix}`);
    }

    /**
     * 计算合约字节码哈希
     */
    calculateBytecodeHash() {
        // 模拟TestUSDT合约的构造函数参数编码
        const constructorParams = ethers.AbiCoder.defaultAbiCoder().encode(
            ["string", "string", "uint8", "uint256", "address"],
            [
                this.contractParams.name,
                this.contractParams.symbol,
                this.contractParams.decimals,
                this.contractParams.initialSupply,
                this.contractParams.owner
            ]
        );
        
        // 简化的字节码（实际部署时需要使用真实的编译后字节码）
        const mockBytecode = ethers.concat([
            "0x608060405234801561001057600080fd5b50", // 简化的合约字节码前缀
            constructorParams
        ]);
        
        return ethers.keccak256(mockBytecode);
    }

    /**
     * 计算CREATE2地址
     */
    computeCreate2Address(salt) {
        const create2Inputs = [
            '0xff',
            this.deployerAddress,
            salt,
            this.bytecodeHash
        ];
        
        const sanitizedInputs = `0x${create2Inputs.map(i => i.slice(2)).join('')}`;
        const hash = ethers.keccak256(sanitizedInputs);
        return ethers.getAddress(`0x${hash.slice(-40)}`);
    }

    /**
     * 检查地址匹配度
     */
    checkAddressMatch(address) {
        const addr = address.toLowerCase().slice(2); // 去掉0x前缀
        const hasPrefix = addr.startsWith(this.targetPrefix.toLowerCase());
        const hasSuffix = addr.endsWith(this.targetSuffix.toLowerCase());
        
        return {
            hasPrefix,
            hasSuffix,
            score: (hasPrefix ? 20 : 0) + (hasSuffix ? 20 : 0)
        };
    }

    /**
     * 批量计算地址
     */
    batchCalculateAddresses(startSalt, count) {
        const results = [];
        
        for (let i = 0; i < count; i++) {
            const saltValue = startSalt + i;
            const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
            const address = this.computeCreate2Address(salt);
            const match = this.checkAddressMatch(address);
            
            results.push({
                saltNumber: saltValue,
                salt: salt,
                address: address,
                ...match
            });
        }
        
        return results;
    }

    /**
     * 快速搜索匹配地址
     */
    fastSearch(maxAttempts = 1000000) {
        console.log(`\n🚀 开始快速地址搜索`);
        console.log(`📊 最大尝试次数: ${maxAttempts.toLocaleString()}`);
        console.log(`📊 理论分析:`);
        console.log(`   前3位匹配概率: 1/4,096 (预期找到 ${Math.floor(maxAttempts/4096)} 个)`);
        console.log(`   后4位匹配概率: 1/65,536 (预期找到 ${Math.floor(maxAttempts/65536)} 个)`);
        console.log(`   前后都匹配概率: 1/268,435,456 (需要约2.68亿次尝试)`);
        
        const matches = {
            prefix: [],
            suffix: [],
            both: []
        };
        
        let bestScore = 0;
        let bestMatch = null;
        const startTime = Date.now();
        
        // 使用随机起始点，避免总是从0开始
        const randomStart = Math.floor(Math.random() * 1000000);
        
        for (let i = 0; i < maxAttempts; i++) {
            const saltValue = randomStart + i;
            const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
            const address = this.computeCreate2Address(salt);
            const match = this.checkAddressMatch(address);
            
            if (match.score > 0) {
                const result = {
                    saltNumber: saltValue,
                    salt: salt,
                    address: address,
                    ...match
                };
                
                if (match.hasPrefix && match.hasSuffix) {
                    matches.both.push(result);
                    console.log(`\n🎉 找到完美匹配！`);
                    console.log(`   地址: ${address}`);
                    console.log(`   盐值: ${salt}`);
                    console.log(`   尝试次数: ${i + 1}`);
                    bestMatch = result;
                    break;
                } else if (match.hasPrefix) {
                    matches.prefix.push(result);
                    if (matches.prefix.length <= 5) { // 只显示前5个
                        console.log(`✅ 前缀匹配 #${matches.prefix.length}: ${address} (盐值: ${saltValue})`);
                    }
                } else if (match.hasSuffix) {
                    matches.suffix.push(result);
                    if (matches.suffix.length <= 5) { // 只显示前5个
                        console.log(`✅ 后缀匹配 #${matches.suffix.length}: ${address} (盐值: ${saltValue})`);
                    }
                }
                
                if (match.score > bestScore) {
                    bestScore = match.score;
                    bestMatch = result;
                }
            }
            
            // 每10万次显示进度
            if ((i + 1) % 100000 === 0) {
                const elapsed = (Date.now() - startTime) / 1000;
                const rate = (i + 1) / elapsed;
                console.log(`⏳ 进度: ${(i + 1).toLocaleString()}/${maxAttempts.toLocaleString()} | 速度: ${Math.round(rate).toLocaleString()}/秒`);
                console.log(`   已找到: 前缀匹配${matches.prefix.length}个, 后缀匹配${matches.suffix.length}个`);
            }
        }
        
        const totalTime = (Date.now() - startTime) / 1000;
        
        console.log(`\n📊 搜索完成！`);
        console.log(`   总用时: ${Math.round(totalTime)}秒`);
        console.log(`   平均速度: ${Math.round(maxAttempts / totalTime).toLocaleString()}/秒`);
        console.log(`   找到前缀匹配: ${matches.prefix.length}个`);
        console.log(`   找到后缀匹配: ${matches.suffix.length}个`);
        console.log(`   找到完美匹配: ${matches.both.length}个`);
        
        return {
            matches,
            bestMatch,
            totalTime,
            searchRate: Math.round(maxAttempts / totalTime)
        };
    }

    /**
     * 显示最佳结果
     */
    displayResults(searchResult) {
        const { matches, bestMatch } = searchResult;
        
        if (matches.both.length > 0) {
            console.log(`\n🎉 找到完美匹配地址！`);
            matches.both.forEach((match, index) => {
                console.log(`${index + 1}. ${match.address}`);
                console.log(`   盐值: ${match.salt}`);
                console.log(`   盐值数字: ${match.saltNumber}`);
            });
        } else if (bestMatch) {
            console.log(`\n🏆 最佳匹配地址:`);
            console.log(`   地址: ${bestMatch.address}`);
            console.log(`   盐值: ${bestMatch.salt}`);
            console.log(`   盐值数字: ${bestMatch.saltNumber}`);
            console.log(`   前缀匹配: ${bestMatch.hasPrefix ? '✅' : '❌'}`);
            console.log(`   后缀匹配: ${bestMatch.hasSuffix ? '✅' : '❌'}`);
        }
        
        console.log(`\n📋 部署信息:`);
        console.log(`{`);
        console.log(`  "deployerAddress": "${this.deployerAddress}",`);
        console.log(`  "targetAddress": "${bestMatch?.address || 'N/A'}",`);
        console.log(`  "salt": "${bestMatch?.salt || 'N/A'}",`);
        console.log(`  "saltNumber": ${bestMatch?.saltNumber || 'N/A'},`);
        console.log(`  "contractParams": ${JSON.stringify(this.contractParams, null, 4)}`);
        console.log(`}`);
    }

    /**
     * 验证计算结果
     */
    verifyCalculation(salt, expectedAddress) {
        const calculatedAddress = this.computeCreate2Address(salt);
        const matches = calculatedAddress.toLowerCase() === expectedAddress.toLowerCase();
        
        console.log(`\n🔍 验证计算结果:`);
        console.log(`   盐值: ${salt}`);
        console.log(`   预期地址: ${expectedAddress}`);
        console.log(`   计算地址: ${calculatedAddress}`);
        console.log(`   匹配结果: ${matches ? '✅ 正确' : '❌ 错误'}`);
        
        return matches;
    }
}

/**
 * 主函数
 */
async function main() {
    const calculator = new PureAddressCalculator();
    
    try {
        // 执行快速搜索 - 增加搜索次数以提高找到完美匹配的概率
        const result = await calculator.fastSearch(10000000); // 1000万次尝试
        
        // 显示结果
        calculator.displayResults(result);
        
        console.log(`\n💡 提示:`);
        console.log(`   这是纯离线计算，不需要网络连接`);
        console.log(`   找到的地址可以通过CREATE2确定性部署`);
        console.log(`   如需找到前后都匹配的地址，建议增加搜索次数到数亿次`);
        
    } catch (error) {
        console.error("💥 计算失败:", error.message);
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

module.exports = { PureAddressCalculator };
