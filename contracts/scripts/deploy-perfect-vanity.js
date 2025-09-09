const { ethers } = require("hardhat");

async function main() {
    console.log(`🚀 部署完美Vanity USDT合约`);
    console.log(`⏰ 开始时间: ${new Date().toLocaleString()}`);
    
    // 使用刚才找到的完美匹配地址
    const perfectMatch = {
        targetAddress: "0x55d7CFC848955e66dbE86Bb47f1EF04825a67955",
        salt: "0x00000000000000000000000000000000000000000000000000000005a5d76776",
        saltNumber: 24257193846
    };
    
    const [deployer] = await ethers.getSigners();
    console.log(`🔑 部署账户: ${deployer.address}`);
    console.log(`💰 余额: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} BNB`);
    
    // 合约参数
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18,
        initialSupply: 1000000000,
        owner: deployer.address
    };
    
    console.log(`\n🎯 完美Vanity地址信息:`);
    console.log(`   目标地址: ${perfectMatch.targetAddress}`);
    console.log(`   前3位: ${perfectMatch.targetAddress.slice(0, 5)} ✅`);
    console.log(`   后4位: ${perfectMatch.targetAddress.slice(-4)} ✅`);
    console.log(`   盐值: ${perfectMatch.salt}`);
    console.log(`   盐值数字: ${perfectMatch.saltNumber}`);
    
    // 使用现有的CREATE2工厂
    const factoryAddress = "0x5E42A21C9B38c2B9670eC5b331ce55F4FFe17580";
    console.log(`\n🏭 使用现有CREATE2工厂: ${factoryAddress}`);
    
    const CREATE2Factory = await ethers.getContractFactory("CREATE2Factory");
    const factory = CREATE2Factory.attach(factoryAddress);
    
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
    
    console.log(`🔧 字节码哈希: ${bytecodeHash}`);
    
    // 验证地址计算
    const predictedAddress = await factory.computeAddress(factoryAddress, perfectMatch.salt, bytecodeHash);
    console.log(`\n🔍 地址验证:`);
    console.log(`   目标地址: ${perfectMatch.targetAddress}`);
    console.log(`   预测地址: ${predictedAddress}`);
    console.log(`   匹配结果: ${perfectMatch.targetAddress.toLowerCase() === predictedAddress.toLowerCase() ? '✅ 完美匹配！' : '❌ 不匹配'}`);
    
    if (perfectMatch.targetAddress.toLowerCase() !== predictedAddress.toLowerCase()) {
        console.log(`❌ 地址不匹配，可能参数不同，停止部署`);
        return;
    }
    
    // 检查目标地址是否已有代码
    const existingCode = await ethers.provider.getCode(perfectMatch.targetAddress);
    if (existingCode !== "0x") {
        console.log(`⚠️  目标地址已有合约: ${perfectMatch.targetAddress}`);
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
    console.log(`\n🚀 部署完美Vanity USDT...`);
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
    
    // 验证是否为完美地址
    const isPerfectVanity = deployedAddress.toLowerCase() === perfectMatch.targetAddress.toLowerCase();
    const hasPrefix = deployedAddress.toLowerCase().startsWith('0x55d');
    const hasSuffix = deployedAddress.toLowerCase().endsWith('7955');
    
    console.log(`\n🎯 Vanity地址验证:`);
    console.log(`   完美匹配: ${isPerfectVanity ? '✅' : '❌'}`);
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
    console.log(`   🎉 前缀: ${deployedAddress.slice(0, 5)} ✅`);
    console.log(`   🎉 后缀: ${deployedAddress.slice(-4)} ✅`);
    console.log(`\n🏆 恭喜！完美的Vanity USDT合约部署完成！`);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
