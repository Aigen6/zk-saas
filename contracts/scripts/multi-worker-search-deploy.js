const { ethers } = require("hardhat");
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');

/**
 * 多线程搜索并立即部署完美Vanity地址
 */
class MultiWorkerVanitySearchDeploy {
    constructor() {
        this.targetPrefix = "55d";
        this.targetSuffix = "7955";
        this.numWorkers = 20; // 固定20个worker
        this.attemptsPerWorker = 13000000; // 每个worker搜索1300万次，总共2.6亿次
        
        // 使用现有的CREATE2工厂
        this.factoryAddress = "0x664a65Ed150F3E67b8d1E06b523435700886A940";
        
        this.workers = [];
        this.results = [];
        this.completedWorkers = 0;
        this.startTime = Date.now();
        this.perfectFound = false;
        this.bestResult = null;
    }

    async deploy() {
        console.log(`🚀 多线程搜索并部署完美Vanity USDT`);
        console.log(`⏰ 开始时间: ${new Date().toLocaleString()}`);
        
        const [deployer] = await ethers.getSigners();
        console.log(`🔑 部署账户: ${deployer.address}`);
        console.log(`💰 余额: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} BNB`);
        console.log(`🏭 使用CREATE2工厂: ${this.factoryAddress}`);
        
        // 准备合约参数和字节码
        const contractParams = {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 18,
            initialSupply: 1000000000,
            owner: this.factoryAddress
        };
        
        console.log(`\n💰 代币参数:`);
        console.log(`   名称: ${contractParams.name}`);
        console.log(`   符号: ${contractParams.symbol}`);
        console.log(`   小数位: ${contractParams.decimals}`);
        console.log(`   初始供应量: ${contractParams.initialSupply.toLocaleString()}`);
        console.log(`   所有者: ${contractParams.owner}`);
        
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
        
        console.log(`\n🔧 字节码哈希: ${bytecodeHash}`);
        
        // 开始多线程搜索
        console.log(`\n🔍 启动${this.numWorkers}个worker并行搜索...`);
        console.log(`🎯 目标: 前3位${this.targetPrefix}，后4位${this.targetSuffix}`);
        console.log(`📊 每个worker搜索: ${this.attemptsPerWorker.toLocaleString()}次`);
        console.log(`📊 总搜索次数: ${(this.numWorkers * this.attemptsPerWorker).toLocaleString()}次`);
        
        const searchResult = await this.startSearch(bytecodeHash);
        
        if (!searchResult) {
            console.log(`❌ 未找到匹配的地址`);
            return;
        }
        
        // 立即部署找到的地址
        await this.deployToAddress(searchResult, bytecode, bytecodeHash, TestUSDT);
    }

    async startSearch(bytecodeHash) {
        return new Promise((resolve, reject) => {
            for (let i = 0; i < this.numWorkers; i++) {
                const startRange = i * this.attemptsPerWorker;
                const endRange = (i + 1) * this.attemptsPerWorker;
                
                const worker = new Worker(__filename, {
                    workerData: {
                        workerId: i,
                        startRange,
                        endRange,
                        factoryAddress: this.factoryAddress,
                        bytecodeHash: bytecodeHash,
                        targetPrefix: this.targetPrefix,
                        targetSuffix: this.targetSuffix
                    }
                });

                worker.on('message', (message) => {
                    if (message.type === 'perfect_match') {
                        console.log(`\n🎉 Worker ${message.data.workerId} 找到完美匹配！`);
                        console.log(`   地址: ${message.data.address}`);
                        console.log(`   前3位: ${message.data.address.slice(0, 5)} ✅`);
                        console.log(`   后4位: ${message.data.address.slice(-4)} ✅`);
                        console.log(`   盐值: ${message.data.salt}`);
                        console.log(`   尝试次数: ${message.data.attempt}`);
                        
                        this.perfectFound = true;
                        this.bestResult = message.data;
                        
                        // 终止所有worker
                        console.log(`🛑 终止所有worker，准备部署...`);
                        this.terminateAllWorkers();
                        resolve(message.data);
                        
                    } else if (message.type === 'prefix_match' && !this.perfectFound) {
                        if (!this.bestResult || message.data.score > this.bestResult.score) {
                            this.bestResult = message.data;
                            console.log(`🎯 Worker ${message.data.workerId} 找到更好的前缀匹配: ${message.data.address}`);
                        }
                        
                    } else if (message.type === 'progress') {
                        // 显示总体进度
                        const totalProcessed = this.completedWorkers * this.attemptsPerWorker + message.data.processed;
                        const totalAttempts = this.numWorkers * this.attemptsPerWorker;
                        const elapsed = (Date.now() - this.startTime) / 1000;
                        const speed = Math.floor(totalProcessed / elapsed);
                        
                        if (totalProcessed % 1000000 === 0) {
                            console.log(`⏳ 总进度: ${totalProcessed.toLocaleString()}/${totalAttempts.toLocaleString()} | 速度: ${speed.toLocaleString()}/秒`);
                            if (this.bestResult) {
                                console.log(`   当前最佳: ${this.bestResult.address} (得分: ${this.bestResult.score})`);
                            }
                        }
                    }
                });

                worker.on('exit', () => {
                    this.completedWorkers++;
                    if (this.completedWorkers === this.numWorkers && !this.perfectFound) {
                        // 所有worker完成，使用最佳结果
                        if (this.bestResult) {
                            console.log(`\n🎯 搜索完成，使用最佳前缀匹配结果`);
                            resolve(this.bestResult);
                        } else {
                            resolve(null);
                        }
                    }
                });

                worker.on('error', reject);
                this.workers.push(worker);
            }
        });
    }

    terminateAllWorkers() {
        this.workers.forEach(worker => {
            try {
                worker.terminate();
            } catch (error) {
                // 忽略终止错误
            }
        });
    }

    async deployToAddress(result, bytecode, bytecodeHash, TestUSDT) {
        console.log(`\n🚀 部署到${result.isPerfect ? '完美' : '前缀匹配'}地址: ${result.address}`);
        
        // 连接到工厂
        const CREATE2Factory = await ethers.getContractFactory("CREATE2Factory");
        const factory = CREATE2Factory.attach(this.factoryAddress);
        
        // 验证地址计算
        const verifyAddress = await factory.computeAddress(this.factoryAddress, result.salt, bytecodeHash);
        console.log(`🔍 地址验证:`);
        console.log(`   目标地址: ${result.address}`);
        console.log(`   工厂计算: ${verifyAddress}`);
        console.log(`   匹配结果: ${result.address.toLowerCase() === verifyAddress.toLowerCase() ? '✅' : '❌'}`);
        
        if (result.address.toLowerCase() !== verifyAddress.toLowerCase()) {
            console.log(`❌ 地址验证失败，停止部署`);
            return;
        }
        
        // 检查目标地址是否已有代码
        const existingCode = await ethers.provider.getCode(result.address);
        if (existingCode !== "0x") {
            console.log(`⚠️  目标地址已有合约: ${result.address}`);
            return;
        }
        
        // 执行部署
        console.log(`📤 发送部署交易...`);
        const deployTx = await factory.deploy(result.salt, bytecode);
        console.log(`   交易哈希: ${deployTx.hash}`);
        
        console.log(`⏳ 等待交易确认...`);
        const receipt = await deployTx.wait();
        
        console.log(`\n🎉 ${result.isPerfect ? '完美' : '前缀匹配'}Vanity USDT部署成功！`);
        console.log(`   合约地址: ${result.address}`);
        console.log(`   交易哈希: ${deployTx.hash}`);
        console.log(`   区块号: ${receipt.blockNumber}`);
        console.log(`   Gas使用: ${receipt.gasUsed.toString()}`);
        
        // 验证vanity地址
        const hasPrefix = result.address.toLowerCase().startsWith('0x55d');
        const hasSuffix = result.address.toLowerCase().endsWith('7955');
        
        console.log(`\n🎯 Vanity地址验证:`);
        console.log(`   前3位(55d): ${hasPrefix ? '✅' : '❌'}`);
        console.log(`   后4位(7955): ${hasSuffix ? '✅' : '❌'}`);
        console.log(`   完美匹配: ${hasPrefix && hasSuffix ? '🎉 是的！' : (hasPrefix ? '👍 前缀匹配' : '❌ 否')}`);
        
        // 验证合约功能
        console.log(`\n🔍 验证合约功能...`);
        const usdtContract = TestUSDT.attach(result.address);
        
        try {
            const name = await usdtContract.name();
            const symbol = await usdtContract.symbol();
            const decimals = await usdtContract.decimals();
            const totalSupply = await usdtContract.totalSupply();
            const owner = await usdtContract.owner();
            
            console.log(`   名称: ${name}`);
            console.log(`   符号: ${symbol}`);
            console.log(`   小数位: ${decimals}`);
            console.log(`   总供应量: ${ethers.formatUnits(totalSupply, decimals)}`);
            console.log(`   所有者: ${owner}`);
            
            console.log(`\n✅ 合约功能验证成功！`);
        } catch (error) {
            console.log(`❌ 合约功能验证失败: ${error.message}`);
        }
        
        console.log(`\n🎊 最终结果:`);
        console.log(`   🎯 Vanity地址: ${result.address}`);
        console.log(`   🏭 CREATE2工厂: ${this.factoryAddress}`);
        console.log(`   🧂 使用盐值: ${result.salt}`);
        console.log(`   📝 BSC浏览器: https://bscscan.com/address/${result.address}`);
        console.log(`   🎉 前缀: ${result.address.slice(0, 5)} ${hasPrefix ? '✅' : '❌'}`);
        console.log(`   🎉 后缀: ${result.address.slice(-4)} ${hasSuffix ? '✅' : '❌'}`);
        
        if (hasPrefix && hasSuffix) {
            console.log(`\n🏆 恭喜！完美的Vanity USDT合约部署完成！`);
        } else if (hasPrefix) {
            console.log(`\n👍 前缀匹配的Vanity USDT合约部署完成！`);
        }
    }
}

// Worker线程代码
if (!isMainThread) {
    const { workerId, startRange, endRange, factoryAddress, bytecodeHash, targetPrefix, targetSuffix } = workerData;
    
    let bestMatch = null;
    let bestScore = 0;
    
    for (let i = startRange; i < endRange; i++) {
        // 高效的盐值生成：worker ID * 10亿 + 当前索引
        const saltValue = workerId * 1000000000 + (i - startRange) + 7000000; // 从700万开始
        const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
        
        // 计算CREATE2地址
        const address = ethers.getCreate2Address(factoryAddress, salt, bytecodeHash);
        
        // 检查前缀和后缀匹配
        const hasPrefix = address.toLowerCase().startsWith(`0x${targetPrefix.toLowerCase()}`);
        const hasSuffix = address.toLowerCase().endsWith(targetSuffix.toLowerCase());
        
        let score = 0;
        if (hasPrefix) score += 20;
        if (hasSuffix) score += 20;
        
        if (hasPrefix && hasSuffix) {
            // 找到完美匹配，立即通知主线程
            parentPort.postMessage({
                type: 'perfect_match',
                data: {
                    workerId,
                    address,
                    salt,
                    saltNumber: saltValue,
                    score: 40,
                    hasPrefix: true,
                    hasSuffix: true,
                    isPerfect: true,
                    attempt: i - startRange + 1
                }
            });
            break;
            
        } else if (score > bestScore) {
            bestScore = score;
            bestMatch = {
                workerId,
                address,
                salt,
                saltNumber: saltValue,
                score,
                hasPrefix,
                hasSuffix,
                isPerfect: false,
                attempt: i - startRange + 1
            };
            
            // 通知找到更好的前缀匹配
            if (hasPrefix) {
                parentPort.postMessage({
                    type: 'prefix_match',
                    data: bestMatch
                });
            }
        }
        
        // 定期报告进度
        if ((i - startRange) % 100000 === 0) {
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
        const searcher = new MultiWorkerVanitySearchDeploy();
        await searcher.deploy();
    }

    main().catch(console.error);
}
