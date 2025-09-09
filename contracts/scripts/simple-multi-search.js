const { ethers } = require("hardhat");
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

if (isMainThread) {
    // 主线程
    async function main() {
        console.log(`🚀 简化版多线程搜索测试`);
        
        // 使用现有工厂
        const factoryAddress = "0x664a65Ed150F3E67b8d1E06b523435700886A940";
        
        // 准备字节码
        const TestUSDT = await ethers.getContractFactory("TestUSDT");
        const contractParams = {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 18,
            initialSupply: 1000000000,
            owner: factoryAddress
        };
        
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
        console.log(`🏭 工厂地址: ${factoryAddress}`);
        
        // 启动5个worker测试
        const numWorkers = 5;
        const attemptsPerWorker = 200000; // 每个worker 20万次
        
        console.log(`\n🔍 启动${numWorkers}个worker，每个搜索${attemptsPerWorker.toLocaleString()}次...`);
        
        let foundResults = [];
        let completedWorkers = 0;
        const startTime = Date.now();
        
        for (let i = 0; i < numWorkers; i++) {
            const worker = new Worker(__filename, {
                workerData: {
                    workerId: i,
                    startSalt: i * 1000000 + 8000000, // 从800万开始
                    attempts: attemptsPerWorker,
                    factoryAddress: factoryAddress,
                    bytecodeHash: bytecodeHash
                }
            });
            
            worker.on('message', (message) => {
                if (message.type === 'result') {
                    foundResults.push(message.data);
                    console.log(`🎯 Worker ${message.data.workerId} 找到匹配:`);
                    console.log(`   地址: ${message.data.address}`);
                    console.log(`   前3位: ${message.data.address.slice(0, 5)} ${message.data.hasPrefix ? '✅' : '❌'}`);
                    console.log(`   后4位: ${message.data.address.slice(-4)} ${message.data.hasSuffix ? '✅' : '❌'}`);
                    console.log(`   得分: ${message.data.score}/40`);
                    
                    if (message.data.score === 40) {
                        console.log(`🎉 找到完美匹配！终止所有worker...`);
                        process.exit(0);
                    }
                    
                } else if (message.type === 'progress') {
                    const elapsed = (Date.now() - startTime) / 1000;
                    const totalProcessed = completedWorkers * attemptsPerWorker + message.data.processed;
                    const speed = Math.floor(totalProcessed / elapsed);
                    console.log(`⏳ Worker ${message.data.workerId}: ${message.data.processed.toLocaleString()}/${attemptsPerWorker.toLocaleString()} | 总速度: ${speed.toLocaleString()}/秒`);
                }
            });
            
            worker.on('exit', () => {
                completedWorkers++;
                console.log(`✅ Worker ${i} 完成`);
                
                if (completedWorkers === numWorkers) {
                    console.log(`\n🏁 所有worker完成！`);
                    console.log(`📊 找到${foundResults.length}个匹配结果`);
                    
                    if (foundResults.length > 0) {
                        // 按得分排序
                        foundResults.sort((a, b) => b.score - a.score);
                        const best = foundResults[0];
                        
                        console.log(`\n🏆 最佳结果:`);
                        console.log(`   地址: ${best.address}`);
                        console.log(`   盐值: ${best.salt}`);
                        console.log(`   得分: ${best.score}/40`);
                        console.log(`   前缀匹配: ${best.hasPrefix ? '✅' : '❌'}`);
                        console.log(`   后缀匹配: ${best.hasSuffix ? '✅' : '❌'}`);
                        
                        if (best.score >= 20) {
                            console.log(`\n✅ 可以使用这个地址部署！`);
                        }
                    }
                    
                    process.exit(0);
                }
            });
            
            worker.on('error', (error) => {
                console.error(`❌ Worker ${i} 错误:`, error);
            });
        }
    }
    
    main().catch(console.error);
    
} else {
    // Worker线程
    const { workerId, startSalt, attempts, factoryAddress, bytecodeHash } = workerData;
    
    console.log(`Worker ${workerId} 开始，起始盐值: ${startSalt}`);
    
    let bestScore = 0;
    let results = [];
    
    for (let i = 0; i < attempts; i++) {
        const saltValue = startSalt + i;
        const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
        
        try {
            // 计算CREATE2地址
            const address = ethers.getCreate2Address(factoryAddress, salt, bytecodeHash);
            
            // 检查匹配
            const hasPrefix = address.toLowerCase().startsWith('0x55d');
            const hasSuffix = address.toLowerCase().endsWith('7955');
            
            let score = 0;
            if (hasPrefix) score += 20;
            if (hasSuffix) score += 20;
            
            if (score > bestScore) {
                bestScore = score;
                
                const result = {
                    workerId,
                    address,
                    salt,
                    saltValue,
                    score,
                    hasPrefix,
                    hasSuffix,
                    attempt: i + 1
                };
                
                // 发送结果
                parentPort.postMessage({
                    type: 'result',
                    data: result
                });
                
                if (score === 40) {
                    // 完美匹配，立即退出
                    break;
                }
            }
            
        } catch (error) {
            console.error(`Worker ${workerId} 计算错误:`, error.message);
        }
        
        // 定期报告进度
        if ((i + 1) % 50000 === 0) {
            parentPort.postMessage({
                type: 'progress',
                data: {
                    workerId,
                    processed: i + 1
                }
            });
        }
    }
    
    console.log(`Worker ${workerId} 完成，最佳得分: ${bestScore}`);
}
