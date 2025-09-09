const { ethers } = require("hardhat");

async function main() {
    console.log(`🚀 直接部署完美Vanity USDT合约`);
    console.log(`⏰ 开始时间: ${new Date().toLocaleString()}`);
    
    // 使用已找到的完美匹配数据
    const perfectMatch = {
        targetAddress: "0x55d7CFC848955e66dbE86Bb47f1EF04825a67955",
        salt: "0x00000000000000000000000000000000000000000000000000000005a5d76776",
        saltNumber: 24257193846
    };
    
    const [deployer] = await ethers.getSigners();
    console.log(`🔑 部署账户: ${deployer.address}`);
    console.log(`💰 余额: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} BNB`);
    
    console.log(`\n🎯 完美Vanity地址数据:`);
    console.log(`   目标地址: ${perfectMatch.targetAddress}`);
    console.log(`   前3位: ${perfectMatch.targetAddress.slice(0, 5)} ✅`);
    console.log(`   后4位: ${perfectMatch.targetAddress.slice(-4)} ✅`);
    console.log(`   盐值: ${perfectMatch.salt}`);
    console.log(`   盐值数字: ${perfectMatch.saltNumber}`);
    
    // 部署CREATE2工厂（如果还没有的话）
    console.log(`\n📦 部署CREATE2工厂...`);
    const CREATE2Factory = await ethers.getContractFactory("CREATE2Factory");
    const factory = await CREATE2Factory.deploy();
    await factory.waitForDeployment();
    
    const factoryAddress = await factory.getAddress();
    console.log(`✅ CREATE2工厂部署成功: ${factoryAddress}`);
    
    // 合约参数（使用工厂地址作为owner，匹配搜索时的设置）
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
    
    // 准备USDT字节码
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
    
    // 验证地址计算
    const predictedAddress = await factory.computeAddress(factoryAddress, perfectMatch.salt, bytecodeHash);
    console.log(`\n🔍 地址验证:`);
    console.log(`   目标地址: ${perfectMatch.targetAddress}`);
    console.log(`   预测地址: ${predictedAddress}`);
    console.log(`   匹配结果: ${perfectMatch.targetAddress.toLowerCase() === predictedAddress.toLowerCase() ? '✅ 完美匹配！' : '❌ 不匹配'}`);
    
    if (perfectMatch.targetAddress.toLowerCase() !== predictedAddress.toLowerCase()) {
        console.log(`❌ 地址不匹配！这可能是因为搜索时使用的工厂地址不同`);
        console.log(`💡 让我尝试调整参数...`);
        
        // 尝试使用搜索脚本中的工厂地址作为owner
        const searchFactoryAddress = "0x2b66e9063f07AC54a59F352e92ef31310B2D5288";
        const adjustedParams = {
            ...contractParams,
            owner: searchFactoryAddress
        };
        
        const adjustedArgs = [
            adjustedParams.name,
            adjustedParams.symbol,
            adjustedParams.decimals,
            adjustedParams.initialSupply,
            adjustedParams.owner
        ];
        
        const adjustedEncoded = ethers.AbiCoder.defaultAbiCoder().encode(
            ["string", "string", "uint8", "uint256", "address"],
            adjustedArgs
        );
        
        const adjustedBytecode = TestUSDT.bytecode + adjustedEncoded.slice(2);
        const adjustedHash = ethers.keccak256(adjustedBytecode);
        
        const adjustedPredicted = await factory.computeAddress(factoryAddress, perfectMatch.salt, adjustedHash);
        
        console.log(`\n🔄 调整后验证:`);
        console.log(`   使用owner: ${searchFactoryAddress}`);
        console.log(`   字节码哈希: ${adjustedHash}`);
        console.log(`   预测地址: ${adjustedPredicted}`);
        console.log(`   匹配结果: ${perfectMatch.targetAddress.toLowerCase() === adjustedPredicted.toLowerCase() ? '✅ 匹配！' : '❌ 仍不匹配'}`);
        
        if (perfectMatch.targetAddress.toLowerCase() === adjustedPredicted.toLowerCase()) {
            console.log(`✅ 找到正确参数！使用调整后的参数部署`);
            // 更新参数
            Object.assign(contractParams, adjustedParams);
            constructorArgs.splice(0, constructorArgs.length, ...adjustedArgs);
            bytecode = adjustedBytecode;
            bytecodeHash = adjustedHash;
        } else {
            console.log(`❌ 仍然不匹配，可能需要不同的搜索参数`);
            return;
        }
    }
    
    // 检查目标地址是否已有代码
    const existingCode = await ethers.provider.getCode(perfectMatch.targetAddress);
    if (existingCode !== "0x") {
        console.log(`⚠️  目标地址已有合约: ${perfectMatch.targetAddress}`);
        console.log(`   代码长度: ${existingCode.length} 字符`);
        return;
    }
    
    // 估算Gas费用
    console.log(`\n⛽ 估算Gas费用...`);
    try {
        const gasEstimate = await factory.deploy.estimateGas(perfectMatch.salt, bytecode);
        const gasPrice = await ethers.provider.getFeeData();
        const estimatedCost = gasEstimate * gasPrice.gasPrice;
        
        console.log(`   预估Gas: ${gasEstimate.toString()}`);
        console.log(`   Gas价格: ${ethers.formatUnits(gasPrice.gasPrice, "gwei")} Gwei`);
        console.log(`   预估费用: ${ethers.formatEther(estimatedCost)} BNB`);
    } catch (error) {
        console.log(`   Gas估算失败: ${error.message}`);
    }
    
    // 执行部署
    console.log(`\n🚀 部署完美Vanity USDT到 ${perfectMatch.targetAddress}...`);
    console.log(`📤 发送部署交易...`);
    
    const deployTx = await factory.deploy(perfectMatch.salt, bytecode);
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
    
    let deployedAddress = perfectMatch.targetAddress;
    if (deployEvent) {
        const parsed = factory.interface.parseLog(deployEvent);
        deployedAddress = parsed.args.deployedAddress;
    }
    
    console.log(`\n🎉 完美Vanity USDT部署成功！`);
    console.log(`   合约地址: ${deployedAddress}`);
    console.log(`   交易哈希: ${deployTx.hash}`);
    console.log(`   区块号: ${receipt.blockNumber}`);
    console.log(`   Gas使用: ${receipt.gasUsed.toString()}`);
    
    // 验证是否为完美vanity地址
    const isPerfectMatch = deployedAddress.toLowerCase() === perfectMatch.targetAddress.toLowerCase();
    const hasPrefix = deployedAddress.toLowerCase().startsWith('0x55d');
    const hasSuffix = deployedAddress.toLowerCase().endsWith('7955');
    
    console.log(`\n🎯 Vanity地址验证:`);
    console.log(`   完美匹配: ${isPerfectMatch ? '🎉 是的！' : '❌ 否'}`);
    console.log(`   前3位(55d): ${hasPrefix ? '✅' : '❌'}`);
    console.log(`   后4位(7955): ${hasSuffix ? '✅' : '❌'}`);
    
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
    console.log(`   🎯 完美Vanity地址: ${deployedAddress}`);
    console.log(`   🏭 CREATE2工厂: ${factoryAddress}`);
    console.log(`   🧂 使用盐值: ${perfectMatch.salt}`);
    console.log(`   📝 BSC浏览器: https://bscscan.com/address/${deployedAddress}`);
    console.log(`   🎉 前缀: ${deployedAddress.slice(0, 5)} ${hasPrefix ? '✅' : '❌'}`);
    console.log(`   🎉 后缀: ${deployedAddress.slice(-4)} ${hasSuffix ? '✅' : '❌'}`);
    
    if (isPerfectMatch && hasPrefix && hasSuffix) {
        console.log(`\n🏆 恭喜！完美的Vanity USDT合约部署完成！`);
        console.log(`🎯 地址完美匹配: 0x55d...7955 格式！`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
