const { ethers } = require("hardhat");

async function main() {
    console.log(`🚀 使用CREATE2工厂部署Vanity USDT合约`);
    console.log(`⏰ 开始时间: ${new Date().toLocaleString()}`);
    
    const [deployer] = await ethers.getSigners();
    console.log(`🔑 部署账户: ${deployer.address}`);
    console.log(`💰 余额: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} BNB`);
    
    // 第一步：部署CREATE2工厂合约
    console.log(`\n📦 第一步：部署CREATE2工厂合约...`);
    const CREATE2Factory = await ethers.getContractFactory("CREATE2Factory");
    const factory = await CREATE2Factory.deploy();
    await factory.waitForDeployment();
    
    const factoryAddress = await factory.getAddress();
    console.log(`✅ CREATE2工厂部署成功: ${factoryAddress}`);
    
    // 第二步：使用工厂地址重新搜索vanity地址
    console.log(`\n🔍 第二步：为工厂地址搜索vanity地址...`);
    
    // 合约参数
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18,
        initialSupply: 1000000000,
        owner: deployer.address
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
    console.log(`🏭 工厂地址: ${factoryAddress}`);
    
    // 快速搜索vanity地址
    const targetPrefix = "55d";
    const maxAttempts = 500000;
    let found = null;
    
    console.log(`🎯 搜索目标: 前3位${targetPrefix}`);
    console.log(`📊 最大尝试次数: ${maxAttempts.toLocaleString()}`);
    
    const startTime = Date.now();
    
    for (let i = 0; i < maxAttempts; i++) {
        const saltValue = i + 2000000; // 从200万开始避免重复
        const salt = ethers.zeroPadValue(ethers.toBeHex(saltValue), 32);
        
        // 使用工厂地址计算CREATE2地址
        const predictedAddress = ethers.getCreate2Address(
            factoryAddress,
            salt,
            bytecodeHash
        );
        
        // 检查前缀匹配
        const hasPrefix = predictedAddress.toLowerCase().startsWith(`0x${targetPrefix.toLowerCase()}`);
        
        if (hasPrefix) {
            found = {
                address: predictedAddress,
                salt: salt,
                saltNumber: saltValue,
                attempt: i + 1
            };
            
            console.log(`🎯 找到匹配 (尝试 ${i + 1}):`);
            console.log(`   地址: ${predictedAddress}`);
            console.log(`   盐值: ${salt}`);
            console.log(`   盐值数字: ${saltValue}`);
            break;
        }
        
        if ((i + 1) % 50000 === 0) {
            const elapsed = (Date.now() - startTime) / 1000;
            const speed = Math.floor((i + 1) / elapsed);
            console.log(`⏳ 进度: ${(i + 1).toLocaleString()}/${maxAttempts.toLocaleString()} | 速度: ${speed.toLocaleString()}/秒`);
        }
    }
    
    if (!found) {
        console.log(`❌ 未找到匹配的vanity地址，请增加搜索范围`);
        return;
    }
    
    // 第三步：使用工厂部署USDT到vanity地址
    console.log(`\n🚀 第三步：部署USDT到vanity地址...`);
    
    // 验证地址计算
    const verifyAddress = await factory.computeAddress(factoryAddress, found.salt, bytecodeHash);
    console.log(`🔍 地址验证:`);
    console.log(`   预测地址: ${found.address}`);
    console.log(`   工厂计算: ${verifyAddress}`);
    console.log(`   匹配结果: ${found.address.toLowerCase() === verifyAddress.toLowerCase() ? '✅' : '❌'}`);
    
    if (found.address.toLowerCase() !== verifyAddress.toLowerCase()) {
        console.log(`❌ 地址计算不匹配，停止部署`);
        return;
    }
    
    // 检查目标地址是否已有代码
    const existingCode = await ethers.provider.getCode(found.address);
    if (existingCode !== "0x") {
        console.log(`⚠️  目标地址已有合约: ${found.address}`);
        return;
    }
    
    // 估算Gas费用
    console.log(`⛽ 估算Gas费用...`);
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
    console.log(`📤 发送部署交易...`);
    const deployTx = await factory.deploy(found.salt, bytecode);
    console.log(`   交易哈希: ${deployTx.hash}`);
    
    console.log(`⏳ 等待交易确认...`);
    const receipt = await deployTx.wait();
    
    // 从事件中获取部署的地址
    const deployEvent = receipt.logs.find(log => {
        try {
            const parsed = factory.interface.parseLog(log);
            return parsed.name === 'ContractDeployed';
        } catch {
            return false;
        }
    });
    
    let deployedAddress = found.address;
    if (deployEvent) {
        const parsed = factory.interface.parseLog(deployEvent);
        deployedAddress = parsed.args.deployedAddress;
    }
    
    console.log(`\n🎉 部署成功！`);
    console.log(`   合约地址: ${deployedAddress}`);
    console.log(`   交易哈希: ${deployTx.hash}`);
    console.log(`   区块号: ${receipt.blockNumber}`);
    console.log(`   Gas使用: ${receipt.gasUsed.toString()}`);
    
    // 验证部署结果
    const isVanityAddress = deployedAddress.toLowerCase() === found.address.toLowerCase();
    console.log(`   Vanity地址: ${isVanityAddress ? '✅ 完美匹配！' : '❌ 地址不匹配'}`);
    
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
    
    console.log(`\n🎯 最终结果:`);
    console.log(`   🏭 CREATE2工厂: ${factoryAddress}`);
    console.log(`   💰 USDT合约: ${deployedAddress}`);
    console.log(`   🧂 使用盐值: ${found.salt}`);
    console.log(`   📝 BSC浏览器: https://bscscan.com/address/${deployedAddress}`);
    console.log(`   🎊 前缀匹配: ${deployedAddress.slice(0, 5)} ✅`);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
