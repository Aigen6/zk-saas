const { ethers } = require("hardhat");
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');

/**
 * 快速搜索前缀匹配的地址
 */
class QuickPrefixSearch {
    constructor() {
        this.targetPrefix = "55d";   // 只搜索前3位匹配
        this.totalAttempts = 5000000; // 500万次快速搜索
        this.numWorkers = Math.max(os.cpus().length, 8);
        
        // 指定的部署地址
        this.factoryAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
        
        // 合约参数 - 使用当前确定的参数
        this.contractParams = {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 18,
            initialSupply: 1000000000,
            owner: this.factoryAddress
        };
        
        this.workers = [];
        this.results = [];
        this.completedWorkers = 0;
        this.startTime = Date.now();
    }

    async getContractBytecodeHash() {
        const TestUSDT = await ethers.getContractFactory("TestUSDT");
        const constructorArgs = [
            this.contractParams.name,
            this.contractParams.symbol,
            this.contractParams.decimals,
            this.contractParams.initialSupply,
            this.contractParams.owner
        ];
        
        const encodedConstructorArgs = ethers.AbiCoder.defaultAbiCoder().encode(
            ["string", "string", "uint8", "uint256", "address"],
            constructorArgs
        );
        
        const bytecode = TestUSDT.bytecode + encodedConstructorArgs.slice(2);
        return ethers.keccak256(bytecode);
    }

    async search() {
        console.log(`🚀 快速前缀搜索开始`);
        console.log(`🎯 目标: 前3位${this.targetPrefix}`);
        console.log(`📊 理论概率: 1/4,096 ≈ 每4千次找到1个`);
        console.log(`📊 总尝试次数: ${this.totalAttempts.toLocaleString()}`);
        console.log(`🔧 使用CPU核心数: ${this.numWorkers}`);
        console.log(`🏭 部署者地址: ${this.factoryAddress}`);
        
        const bytecodeHash = await this.getContractBytecodeHash();
        console.log(`🔧 字节码哈希: ${bytecodeHash}`);
        console.log(`\n🔍 开始搜索...\n`);

        return new Promise((resolve, reject) => {
            const attemptsPerWorker = Math.floor(this.totalAttempts / this.numWorkers);
            
            for (let i = 0; i < this.numWorkers; i++) {
                const worker = new Worker(__filename, {
                    workerData: {
                        workerId: i,
                        startRange: i * attemptsPerWorker,
                        endRange: (i + 1) * attemptsPerWorker,
                        factoryAddress: this.factoryAddress,
                        bytecodeHash: bytecodeHash,
                        targetPrefix: this.targetPrefix
                    }
                });

                worker.on('message', (message) => {
                    if (message.type === 'result') {
                        this.results.push(message.data);
                        console.log(`🎯 Worker ${message.data.workerId} 找到匹配 (尝试 ${message.data.attempt}):`);
                        console.log(`   地址: ${message.data.address}`);
                        console.log(`   盐值: ${message.data.salt}`);
                        console.log(`   盐值数字: ${message.data.saltNumber}`);
                        console.log(`   前缀匹配: ✅`);
                    } else if (message.type === 'progress') {
                        // 显示进度
                        const totalProcessed = this.completedWorkers * attemptsPerWorker + message.data.processed;
                        const speed = Math.floor(totalProcessed / ((Date.now() - this.startTime) / 1000));
                        if (totalProcessed % 100000 === 0) {
                            console.log(`⏳ 进度: ${totalProcessed.toLocaleString()}/${this.totalAttempts.toLocaleString()} | 速度: ${speed.toLocaleString()}/秒`);
                        }
                    }
                });

                worker.on('exit', () => {
                    this.completedWorkers++;
                    if (this.completedWorkers === this.numWorkers) {
                        this.showResults();
                        resolve(this.results);
                    }
                });

                worker.on('error', reject);
                this.workers.push(worker);
            }
        });
    }

    showResults() {
        const duration = (Date.now() - this.startTime) / 1000;
        const speed = Math.floor(this.totalAttempts / duration);
        
        console.log(`\n🏁 搜索完成！`);
        console.log(`⏱️  总耗时: ${duration.toFixed(2)}秒`);
        console.log(`🚀 平均速度: ${speed.toLocaleString()}/秒`);
        console.log(`📊 总尝试次数: ${this.totalAttempts.toLocaleString()}`);
        console.log(`🎯 找到匹配数量: ${this.results.length}`);
        
        if (this.results.length > 0) {
            // 按得分排序，选择最佳结果
            this.results.sort((a, b) => b.score - a.score);
            const best = this.results[0];
            
            console.log(`\n🏆 最佳结果:`);
            console.log(`   地址: ${best.address}`);
            console.log(`   盐值: ${best.salt}`);
            console.log(`   盐值数字: ${best.saltNumber}`);
            console.log(`   前缀匹配: ✅`);
            
            console.log(`\n✅ 可以使用这个地址部署！`);
            console.log(`🚀 部署参数:`);
            console.log(`   部署者: ${this.factoryAddress}`);
            console.log(`   盐值: ${best.salt}`);
            console.log(`   目标地址: ${best.address}`);
        } else {
            console.log(`\n❌ 未找到匹配的地址`);
            console.log(`💡 建议增加搜索范围或降低匹配要求`);
        }
    }
}

// Worker线程代码
if (!isMainThread) {
    const { workerId, startRange, endRange, factoryAddress, bytecodeHash, targetPrefix } = workerData;
    
    let bestMatch = null;
    let bestScore = 0;
    
    for (let i = startRange; i < endRange; i++) {
        // 简单的盐值生成
        const saltValue = workerId * 1000000 + (i - startRange);
        const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
        
        // 计算CREATE2地址
        const create2Inputs = [
            '0xff',
            factoryAddress.slice(2),
            salt.slice(2),
            bytecodeHash.slice(2)
        ].join('');
        
        const hash = ethers.keccak256('0x' + create2Inputs);
        const address = ethers.getAddress('0x' + hash.slice(26));
        
        // 检查前缀匹配
        const hasPrefix = address.toLowerCase().startsWith(`0x${targetPrefix.toLowerCase()}`);
        
        if (hasPrefix) {
            const score = 20; // 前缀匹配得20分
            
            if (score > bestScore) {
                bestScore = score;
                bestMatch = {
                    workerId,
                    address,
                    salt,
                    saltNumber: saltValue,
                    score,
                    hasPrefix,
                    attempt: i - startRange + 1
                };
                
                // 立即报告找到的匹配
                parentPort.postMessage({
                    type: 'result',
                    data: bestMatch
                });
            }
        }
        
        // 定期报告进度
        if ((i - startRange) % 10000 === 0) {
            parentPort.postMessage({
                type: 'progress',
                data: { processed: i - startRange }
            });
        }
    }
}

// 主线程执行
if (isMainThread) {
    async function main() {
        const search = new QuickPrefixSearch();
        await search.search();
    }

    main().catch(console.error);
}
