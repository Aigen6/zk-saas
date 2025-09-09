const { ethers } = require("hardhat");

async function main() {
    console.log(`🚀 使用现有工厂搜索并部署完美Vanity USDT`);
    console.log(`⏰ 开始时间: ${new Date().toLocaleString()}`);
    
    // 使用已部署的CREATE2工厂
    const factoryAddress = "0x664a65Ed150F3E67b8d1E06b523435700886A940";
    
    const [deployer] = await ethers.getSigners();
    console.log(`🔑 部署账户: ${deployer.address}`);
    console.log(`💰 余额: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} BNB`);
    console.log(`🏭 使用现有CREATE2工厂: ${factoryAddress}`);
    
    // 连接到现有工厂
    const CREATE2Factory = await ethers.getContractFactory("CREATE2Factory");
    const factory = CREATE2Factory.attach(factoryAddress);
    
    // 合约参数
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18,
        initialSupply: 1000000000,
        owner: factoryAddress // 使用工厂地址作为owner
    };
    
    console.log(`\n💰 代币参数:`);
    console.log(`   名称: ${contractParams.name}`);
    console.log(`   符号: ${contractParams.symbol}`);
    console.log(`   小数位: ${contractParams.decimals}`);
    console.log(`   初始供应量: ${contractParams.initialSupply.toLocaleString()}`);
    console.log(`   所有者: ${contractParams.owner}`);
    
    // 准备字节码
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
    
    // 现场搜索完美地址
    console.log(`\n🔍 使用工厂地址搜索完美vanity地址...`);
    const targetPrefix = "55d";
    const targetSuffix = "7955";
    const maxAttempts = 3000000; // 300万次尝试
    
    console.log(`🎯 搜索目标: 前3位${targetPrefix}，后4位${targetSuffix}`);
    console.log(`📊 最大尝试次数: ${maxAttempts.toLocaleString()}`);
    
    let found = null;
    const startTime = Date.now();
    
    for (let i = 0; i < maxAttempts; i++) {
        const saltValue = i + 6000000; // 从600万开始
        const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
        
        // 使用现有工厂地址计算CREATE2地址
        const predictedAddress = ethers.getCreate2Address(
            factoryAddress,
            salt,
            bytecodeHash
        );
        
        // 检查前缀和后缀匹配
        const hasPrefix = predictedAddress.toLowerCase().startsWith(`0x${targetPrefix.toLowerCase()}`);
        const hasSuffix = predictedAddress.toLowerCase().endsWith(targetSuffix.toLowerCase());
        
        if (hasPrefix && hasSuffix) {
            found = {
                address: predictedAddress,
                salt: salt,
                saltNumber: saltValue,
                attempt: i + 1,
                isPerfect: true
            };
            
            console.log(`🎉 找到完美匹配 (尝试 ${i + 1}):`);
            console.log(`   地址: ${predictedAddress}`);
            console.log(`   前3位: ${predictedAddress.slice(0, 5)} ✅`);
            console.log(`   后4位: ${predictedAddress.slice(-4)} ✅`);
            console.log(`   盐值: ${salt}`);
            console.log(`   盐值数字: ${saltValue}`);
            break;
        }
        
        // 如果没找到完美匹配，记录前缀匹配
        if (hasPrefix && (!found || !found.isPerfect)) {
            found = {
                address: predictedAddress,
                salt: salt,
                saltNumber: saltValue,
                attempt: i + 1,
                isPerfect: false
            };
        }
        
        if ((i + 1) % 200000 === 0) {
            const elapsed = (Date.now() - startTime) / 1000;
            const speed = Math.floor((i + 1) / elapsed);
            console.log(`⏳ 进度: ${(i + 1).toLocaleString()}/${maxAttempts.toLocaleString()} | 速度: ${speed.toLocaleString()}/秒`);
            
            if (found && !found.isPerfect) {
                console.log(`   当前最佳: ${found.address} (前缀匹配)`);
            }
        }
    }
    
    if (!found) {
        console.log(`❌ 未找到任何匹配的地址`);
        return;
    }
    
    console.log(`\n${found.isPerfect ? '🎉 找到完美匹配！' : '🎯 找到前缀匹配'}`);
    console.log(`   地址: ${found.address}`);
    console.log(`   盐值: ${found.salt}`);
    console.log(`   前3位: ${found.address.slice(0, 5)} ${found.address.toLowerCase().startsWith('0x55d') ? '✅' : '❌'}`);
    console.log(`   后4位: ${found.address.slice(-4)} ${found.address.toLowerCase().endsWith('7955') ? '✅' : '❌'}`);
    
    // 立即部署
    console.log(`\n🚀 立即部署到找到的vanity地址...`);
    
    // 最终验证地址计算
    const finalVerify = await factory.computeAddress(factoryAddress, found.salt, bytecodeHash);
    console.log(`🔍 最终验证:`);
    console.log(`   目标地址: ${found.address}`);
    console.log(`   工厂计算: ${finalVerify}`);
    console.log(`   匹配结果: ${found.address.toLowerCase() === finalVerify.toLowerCase() ? '✅ 完美！' : '❌ 错误'}`);
    
    if (found.address.toLowerCase() !== finalVerify.toLowerCase()) {
        console.log(`❌ 最终验证失败，停止部署`);
        return;
    }
    
    // 检查目标地址是否已有代码
    const existingCode = await ethers.provider.getCode(found.address);
    if (existingCode !== "0x") {
        console.log(`⚠️  目标地址已有合约: ${found.address}`);
        return;
    }
    
    // 估算Gas费用
    console.log(`\n⛽ 估算Gas费用...`);
    try {
        const gasEstimate = await factory.deploy.estimateGas(found.salt, bytecode);
        const gasPrice = await ethers.provider.getFeeData();
        const estimatedCost = gasEstimate * gasPrice.gasPrice;
        
        console.log(`   预估Gas: ${gasEstimate.toString()}`);
        console.log(`   Gas价格: ${ethers.formatUnits(gasPrice.gasPrice, "gwei")} Gwei`);
        console.log(`   预估费用: ${ethers.formatEther(estimatedCost)} BNB`);
    } catch (error) {
        console.log(`   Gas估算失败: ${error.message}`);
    }
    
    // 执行部署
    console.log(`\n📤 发送部署交易...`);
    const deployTx = await factory.deploy(found.salt, bytecode);
    console.log(`   交易哈希: ${deployTx.hash}`);
    
    console.log(`⏳ 等待交易确认...`);
    const receipt = await deployTx.wait();
    
    const deployedAddress = found.address;
    
    console.log(`\n🎉 ${found.isPerfect ? '完美' : '前缀匹配'}Vanity USDT部署成功！`);
    console.log(`   合约地址: ${deployedAddress}`);
    console.log(`   交易哈希: ${deployTx.hash}`);
    console.log(`   区块号: ${receipt.blockNumber}`);
    console.log(`   Gas使用: ${receipt.gasUsed.toString()}`);
    
    // 验证vanity地址
    const hasPrefix = deployedAddress.toLowerCase().startsWith('0x55d');
    const hasSuffix = deployedAddress.toLowerCase().endsWith('7955');
    
    console.log(`\n🎯 Vanity地址最终验证:`);
    console.log(`   前3位(55d): ${hasPrefix ? '✅' : '❌'}`);
    console.log(`   后4位(7955): ${hasSuffix ? '✅' : '❌'}`);
    console.log(`   完美匹配: ${hasPrefix && hasSuffix ? '🎉 是的！' : (hasPrefix ? '👍 前缀匹配' : '❌ 否')}`);
    
    // 验证合约功能
    console.log(`\n🔍 验证合约功能...`);
    const usdtContract = TestUSDT.attach(deployedAddress);
    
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
    console.log(`   🎯 Vanity地址: ${deployedAddress}`);
    console.log(`   🏭 CREATE2工厂: ${factoryAddress}`);
    console.log(`   🧂 使用盐值: ${found.salt}`);
    console.log(`   📝 BSC浏览器: https://bscscan.com/address/${deployedAddress}`);
    console.log(`   🎉 前缀: ${deployedAddress.slice(0, 5)} ${hasPrefix ? '✅' : '❌'}`);
    console.log(`   🎉 后缀: ${deployedAddress.slice(-4)} ${hasSuffix ? '✅' : '❌'}`);
    
    if (hasPrefix && hasSuffix) {
        console.log(`\n🏆 恭喜！完美的Vanity USDT合约部署完成！`);
        console.log(`🎯 地址完美匹配: 0x55d...7955 格式！`);
    } else if (hasPrefix) {
        console.log(`\n👍 前缀匹配的Vanity USDT合约部署完成！`);
        console.log(`🎯 地址前缀匹配: 0x55d... 格式！`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
