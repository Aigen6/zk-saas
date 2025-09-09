const { ethers } = require("hardhat");

async function main() {
    console.log(`🚀 部署新找到的完美Vanity USDT合约`);
    console.log(`⏰ 开始时间: ${new Date().toLocaleString()}`);
    
    // 刚才搜索到的完美匹配地址
    const newPerfectMatch = {
        targetAddress: "0x55d7CFC848955e66dbE86Bb47f1EF04825a67955",
        salt: "0x00000000000000000000000000000000000000000000000000000005a5d76776",
        saltNumber: 24257193846,
        // 这个地址是用搜索脚本的工厂地址找到的
        searchFactoryAddress: "0x2b66e9063f07AC54a59F352e92ef31310B2D5288"
    };
    
    const [deployer] = await ethers.getSigners();
    console.log(`🔑 部署账户: ${deployer.address}`);
    console.log(`💰 余额: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} BNB`);
    
    console.log(`\n🎯 新找到的完美Vanity地址:`);
    console.log(`   目标地址: ${newPerfectMatch.targetAddress}`);
    console.log(`   前3位: ${newPerfectMatch.targetAddress.slice(0, 5)} ✅`);
    console.log(`   后4位: ${newPerfectMatch.targetAddress.slice(-4)} ✅`);
    console.log(`   盐值: ${newPerfectMatch.salt}`);
    console.log(`   搜索时的工厂地址: ${newPerfectMatch.searchFactoryAddress}`);
    
    // 第一步：部署新的CREATE2工厂
    console.log(`\n📦 第一步：部署新的CREATE2工厂...`);
    const CREATE2Factory = await ethers.getContractFactory("CREATE2Factory");
    const factory = await CREATE2Factory.deploy();
    await factory.waitForDeployment();
    
    const factoryAddress = await factory.getAddress();
    console.log(`✅ 新CREATE2工厂部署成功: ${factoryAddress}`);
    
    // 第二步：使用新工厂地址重新搜索
    console.log(`\n🔍 第二步：为新工厂地址快速搜索完美地址...`);
    
    // 合约参数（使用搜索脚本中的参数）
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18,
        initialSupply: 1000000000,
        owner: factoryAddress // 使用工厂地址作为owner，匹配搜索脚本
    };
    
    // 获取TestUSDT字节码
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
    
    console.log(`🔧 字节码哈希: ${bytecodeHash}`);
    console.log(`🏭 新工厂地址: ${factoryAddress}`);
    
    // 快速搜索完美地址
    const targetPrefix = "55d";
    const targetSuffix = "7955";
    const maxAttempts = 1000000; // 100万次尝试
    let found = null;
    
    console.log(`🎯 搜索目标: 前3位${targetPrefix}，后4位${targetSuffix}`);
    console.log(`📊 最大尝试次数: ${maxAttempts.toLocaleString()}`);
    
    const startTime = Date.now();
    
    for (let i = 0; i < maxAttempts; i++) {
        const saltValue = i + 3000000; // 从300万开始避免重复
        const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
        
        // 使用新工厂地址计算CREATE2地址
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
                attempt: i + 1
            };
            
            console.log(`🎉 找到完美匹配 (尝试 ${i + 1}):`);
            console.log(`   地址: ${predictedAddress}`);
            console.log(`   前3位: ${predictedAddress.slice(0, 5)} ✅`);
            console.log(`   后4位: ${predictedAddress.slice(-4)} ✅`);
            console.log(`   盐值: ${salt}`);
            console.log(`   盐值数字: ${saltValue}`);
            break;
        }
        
        if ((i + 1) % 100000 === 0) {
            const elapsed = (Date.now() - startTime) / 1000;
            const speed = Math.floor((i + 1) / elapsed);
            console.log(`⏳ 进度: ${(i + 1).toLocaleString()}/${maxAttempts.toLocaleString()} | 速度: ${speed.toLocaleString()}/秒`);
        }
    }
    
    if (!found) {
        console.log(`❌ 未找到完美匹配的地址，使用前缀匹配地址`);
        // 如果没找到完美匹配，至少找一个前缀匹配的
        for (let i = 0; i < 100000; i++) {
            const saltValue = i + 4000000;
            const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
            const predictedAddress = ethers.getCreate2Address(factoryAddress, salt, bytecodeHash);
            
            if (predictedAddress.toLowerCase().startsWith(`0x${targetPrefix.toLowerCase()}`)) {
                found = {
                    address: predictedAddress,
                    salt: salt,
                    saltNumber: saltValue,
                    attempt: i + 1,
                    isPerfect: false
                };
                console.log(`🎯 找到前缀匹配: ${predictedAddress}`);
                break;
            }
        }
    } else {
        found.isPerfect = true;
    }
    
    if (!found) {
        console.log(`❌ 未找到任何匹配的地址`);
        return;
    }
    
    // 第三步：部署到找到的地址
    console.log(`\n🚀 第三步：部署USDT到${found.isPerfect ? '完美' : '前缀匹配'}地址...`);
    
    // 验证地址计算
    const verifyAddress = await factory.computeAddress(factoryAddress, found.salt, bytecodeHash);
    console.log(`🔍 地址验证:`);
    console.log(`   目标地址: ${found.address}`);
    console.log(`   工厂计算: ${verifyAddress}`);
    console.log(`   匹配结果: ${found.address.toLowerCase() === verifyAddress.toLowerCase() ? '✅' : '❌'}`);
    
    // 检查目标地址是否已有代码
    const existingCode = await ethers.provider.getCode(found.address);
    if (existingCode !== "0x") {
        console.log(`⚠️  目标地址已有合约: ${found.address}`);
        return;
    }
    
    // 执行部署
    console.log(`📤 发送部署交易...`);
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
    
    console.log(`\n🎯 Vanity地址验证:`);
    console.log(`   前3位(55d): ${hasPrefix ? '✅' : '❌'}`);
    console.log(`   后4位(7955): ${hasSuffix ? '✅' : '❌'}`);
    console.log(`   完美匹配: ${hasPrefix && hasSuffix ? '🎉 是的！' : '❌ 否'}`);
    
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
    } else if (hasPrefix) {
        console.log(`\n👍 前缀匹配的Vanity USDT合约部署完成！`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
