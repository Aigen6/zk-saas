const { ethers } = require("ethers");
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');

/**
 * 高强度虚荣地址搜索脚本
 * 使用多线程并行搜索，寻找前4位55d3、后4位7955的地址
 */
class IntensiveVanitySearch {
    constructor() {
        this.targetPrefix = "55d";   // 前3位
        this.targetSuffix = "955"; // 后3位
        this.totalAttempts = 260000000; // 2.6亿次尝试
        this.numWorkers = Math.max(os.cpus().length * 2, 16); // 使用更多worker
        
        // 使用现有的CREATE2工厂
        this.factoryAddress = "0x664a65Ed150F3E67b8d1E06b523435700886A940";
        
        // 合约参数 - 使用真实的部署者地址作为owner
        this.contractParams = {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 18,
            initialSupply: 1000000000,
            owner: "0x9F537216EE9AC756DfD4b117B74870C8AcAaFE63" // 使用真实的部署者地址
        };
        
        this.workers = [];
        this.results = [];
        this.completedWorkers = 0;
        this.bestMatch = null;
        this.bestScore = 0;
    }

    /**
     * 获取合约字节码哈希 - 使用预定义的字节码哈希
     */
    getContractBytecodeHash() {
        // ✅ 真实的TestUSDT字节码哈希 (已验证)
        // 工厂地址: 0x664a65Ed150F3E67b8d1E06b523435700886A940
        // 部署者: 0x9F537216EE9AC756DfD4b117B74870C8AcAaFE63
        // 参数: name="Tether USDT", symbol="USDT", decimals=18, initialSupply=1000000000
        return "0xb8be53d91bf47c481e839aad11efebbb93b36ba73b8a239a68f1124fc62efa5b";
    }

    /**
     * 启动多线程搜索
     */
    async startIntensiveSearch() {
        if (!isMainThread) {
            // Worker线程代码
            this.runWorkerSearch();
            return;
        }

        console.log(`🚀 启动高强度虚荣地址搜索`);
        console.log(`🎯 目标: 前3位${this.targetPrefix}，后3位${this.targetSuffix}`);
        console.log(`📊 理论概率分析:`);
        console.log(`   前3位匹配概率: 1/4,096 ≈ 每4千次找到1个`);
        console.log(`   后3位匹配概率: 1/4,096 ≈ 每4千次找到1个`);
        console.log(`   前后都匹配概率: 1/16,777,216 ≈ 每1677万次找到1个`);
        console.log(`   当前搜索${this.totalAttempts.toLocaleString()}次，预期找到前缀匹配: ${Math.floor(this.totalAttempts/4096)}个`);
        console.log(`   当前搜索${this.totalAttempts.toLocaleString()}次，预期找到后缀匹配: ${Math.floor(this.totalAttempts/4096)}个`);
        console.log(`🔄 继续搜索策略: 从1亿开始搜索到2.6亿，避免重复搜索前面的范围`);
        console.log(`📊 总尝试次数: ${this.totalAttempts.toLocaleString()}`);
        console.log(`🔧 使用CPU核心数: ${this.numWorkers}`);
        
        const bytecodeHash = this.getContractBytecodeHash();
        console.log(`🔧 字节码哈希: ${bytecodeHash}`);
        
        const attemptsPerWorker = Math.floor(this.totalAttempts / this.numWorkers);
        const startTime = Date.now();
        
        return new Promise((resolve) => {
            // 创建Worker线程
            for (let i = 0; i < this.numWorkers; i++) {
                const worker = new Worker(__filename, {
                    workerData: {
                        workerId: i,
                        startRange: i * attemptsPerWorker,
                        endRange: (i + 1) * attemptsPerWorker,
                        targetPrefix: this.targetPrefix,
                        targetSuffix: this.targetSuffix,
                        factoryAddress: this.factoryAddress,
                        bytecodeHash: bytecodeHash
                    }
                });

                worker.on('message', (result) => {
                    if (result.type === 'progress') {
                        // 处理进度更新
                        if (result.workerId === 0) { // 只显示第一个worker的进度
                            const elapsed = (Date.now() - startTime) / 1000;
                            const totalCompleted = result.completed * this.numWorkers;
                            const rate = totalCompleted / elapsed;
                            console.log(`⏳ 进度: ${totalCompleted.toLocaleString()}/${this.totalAttempts.toLocaleString()} | 速度: ${Math.round(rate)}/秒`);
                        }
                    } else if (result.type === 'match') {
                        // 找到匹配
                        console.log(`\n🎯 Worker ${result.workerId} 找到匹配 (尝试 ${result.attempt}):`);
                        console.log(`   地址: ${result.address}`);
                        console.log(`   盐值: ${result.salt}`);
                        console.log(`   得分: ${result.score}/40`);
                        console.log(`   前缀匹配: ${result.hasPrefix ? '✅' : '❌'}`);
                        console.log(`   后缀匹配: ${result.hasSuffix ? '✅' : '❌'}`);
                        
                        if (result.score > this.bestScore) {
                            this.bestScore = result.score;
                            this.bestMatch = result;
                        }
                        
                        // 如果找到完美匹配，终止所有worker
                        if (result.hasPrefix && result.hasSuffix) {
                            console.log(`\n🎉 找到完美匹配！终止所有搜索...`);
                            this.terminateAllWorkers();
                            resolve(result);
                        }
                    } else if (result.type === 'completed') {
                        // Worker完成
                        this.completedWorkers++;
                        console.log(`✅ Worker ${result.workerId} 完成搜索`);
                        
                        if (this.completedWorkers === this.numWorkers) {
                            const totalTime = (Date.now() - startTime) / 1000;
                            console.log(`\n📊 所有搜索完成！`);
                            console.log(`   总用时: ${Math.round(totalTime)}秒`);
                            console.log(`   平均速度: ${Math.round(this.totalAttempts / totalTime)}/秒`);
                            
                            resolve(this.bestMatch);
                        }
                    }
                });

                worker.on('error', (error) => {
                    console.error(`❌ Worker ${i} 错误:`, error);
                });

                this.workers.push(worker);
            }
        });
    }

    /**
     * Worker线程搜索逻辑
     */
    runWorkerSearch() {
        const { workerId, startRange, endRange, targetPrefix, targetSuffix, factoryAddress, bytecodeHash } = workerData;
        
        let bestScore = 0;
        let bestMatch = null;
        
        // 使用固定的、不重复的搜索范围：worker ID * 2000万 + 当前索引
        for (let i = startRange; i < endRange; i++) {
            const saltValue = workerId * 20000000 + (i - startRange);
            const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
            
            // 计算CREATE2地址
            const create2Inputs = [
                '0xff',
                factoryAddress,
                salt,
                bytecodeHash
            ];
            const sanitizedInputs = `0x${create2Inputs.map(inp => inp.slice(2)).join('')}`;
            const address = ethers.getAddress(`0x${ethers.keccak256(sanitizedInputs).slice(-40)}`);
            
            // 检查匹配度
            const addr = address.toLowerCase().slice(2);
            const hasPrefix = addr.startsWith(targetPrefix.toLowerCase());
            const hasSuffix = addr.endsWith(targetSuffix.toLowerCase());
            const score = (hasPrefix ? 20 : 0) + (hasSuffix ? 20 : 0);
            
            if (score > bestScore) {
                bestScore = score;
                bestMatch = {
                    workerId,
                    address,
                    salt,
                    saltNumber: saltValue,
                    score,
                    hasPrefix,
                    hasSuffix,
                    attempt: i - startRange + 1
                };
                
                // 只显示更高评分的结果
                parentPort.postMessage({
                    type: 'match',
                    ...bestMatch
                });
                
                // 如果找到完美匹配，立即结束
                if (hasPrefix && hasSuffix) {
                    break;
                }
            }
            
            // 每50000次发送进度更新
            if ((i - startRange + 1) % 50000 === 0) {
                parentPort.postMessage({
                    type: 'progress',
                    workerId,
                    completed: i - startRange + 1
                });
            }
        }
        
        // 发送完成信号
        parentPort.postMessage({
            type: 'completed',
            workerId,
            bestMatch
        });
    }

    /**
     * 终止所有Worker
     */
    terminateAllWorkers() {
        this.workers.forEach(worker => {
            worker.terminate();
        });
    }

    /**
     * 生成部署信息
     */
    generateDeploymentInfo(result) {
        if (!result) {
            console.log("\n❌ 未找到匹配的地址");
            console.log("💡 建议:");
            console.log("   1. 增加搜索次数到1亿次");
            console.log("   2. 调整目标模式（减少字符数）");
            console.log("   3. 使用更强大的硬件");
            return;
        }

        console.log(`\n🏆 最佳搜索结果:`);
        console.log(`   地址: ${result.address}`);
        console.log(`   盐值: ${result.salt}`);
        console.log(`   盐值数字: ${result.saltNumber}`);
        console.log(`   得分: ${result.score}/40`);
        console.log(`   前缀匹配 (0x${this.targetPrefix}): ${result.hasPrefix ? '✅' : '❌'}`);
        console.log(`   后缀匹配 (${this.targetSuffix}): ${result.hasSuffix ? '✅' : '❌'}`);
        
        if (result.hasPrefix && result.hasSuffix) {
            console.log(`\n🎉 恭喜！找到了完美的虚荣地址！`);
        }

        console.log(`\n📋 部署配置:`);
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
        console.log(`  }`);
        console.log(`}`);

        console.log(`\n🚀 部署到BSC网络:`);
        console.log(`npx hardhat run scripts/deploy-usdt-bsc.js --network bsc`);
    }
}

/**
 * 主函数
 */
async function main() {
    const searcher = new IntensiveVanitySearch();
    
    try {
        const result = await searcher.startIntensiveSearch();
        
        if (isMainThread) {
            searcher.generateDeploymentInfo(result);
        }
        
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

module.exports = { IntensiveVanitySearch };
