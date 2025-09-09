const { ethers } = require("hardhat");

async function main() {
    console.log(`🚀 部署 Vanity USDT 合约到 BSC 网络`);
    console.log(`⏰ 开始时间: ${new Date().toLocaleString()}`);
    
    // 部署参数（从搜索结果获得）
    const deployParams = {
        deployerAddress: "0x9F537216EE9AC756DfD4b117B74870C8AcAaFE63", // 当前部署账户
        salt: "0x00000000000000000000000000000000000000000000000000000000000f58cf",
        saltNumber: 1005775,
        targetAddress: "0x55Db9E38889805304683201E7A5116117bCFA016"
    };
    
    // 合约参数
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT",
        decimals: 18,
        initialSupply: 1000000000,
        owner: deployParams.deployerAddress
    };
    
    console.log(`\n📊 部署信息:`);
    console.log(`   部署者地址: ${deployParams.deployerAddress}`);
    console.log(`   目标地址: ${deployParams.targetAddress}`);
    console.log(`   盐值: ${deployParams.salt}`);
    console.log(`   盐值数字: ${deployParams.saltNumber}`);
    console.log(`\n💰 代币信息:`);
    console.log(`   名称: ${contractParams.name}`);
    console.log(`   符号: ${contractParams.symbol}`);
    console.log(`   小数位: ${contractParams.decimals}`);
    console.log(`   初始供应量: ${contractParams.initialSupply.toLocaleString()}`);
    console.log(`   所有者: ${contractParams.owner}`);
    
    // 获取部署者账户
    const [deployer] = await ethers.getSigners();
    console.log(`\n🔑 部署账户:`);
    console.log(`   地址: ${deployer.address}`);
    console.log(`   余额: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} BNB`);
    
    // 验证部署者地址
    if (deployer.address.toLowerCase() !== deployParams.deployerAddress.toLowerCase()) {
        console.log(`\n⚠️  警告: 当前部署账户与预期不符！`);
        console.log(`   当前账户: ${deployer.address}`);
        console.log(`   预期账户: ${deployParams.deployerAddress}`);
        console.log(`   这将导致部署到不同的地址！`);
        
        // 询问是否继续
        console.log(`\n❓ 是否要继续部署？请确认后手动继续...`);
        // 这里可以添加用户确认逻辑
    }
    
    // 获取合约工厂
    console.log(`\n🔧 准备合约部署...`);
    const TestUSDT = await ethers.getContractFactory("TestUSDT");
    
    // 验证地址计算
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
    
    const predictedAddress = ethers.getCreate2Address(
        deployer.address,
        deployParams.salt,
        bytecodeHash
    );
    
    console.log(`🔍 地址验证:`);
    console.log(`   字节码哈希: ${bytecodeHash}`);
    console.log(`   预测地址: ${predictedAddress}`);
    console.log(`   目标地址: ${deployParams.targetAddress}`);
    console.log(`   地址匹配: ${predictedAddress.toLowerCase() === deployParams.targetAddress.toLowerCase() ? '✅' : '❌'}`);
    
    if (predictedAddress.toLowerCase() !== deployParams.targetAddress.toLowerCase()) {
        console.log(`\n❌ 错误: 预测地址与目标地址不匹配！`);
        console.log(`💡 可能原因:`);
        console.log(`   1. 部署者地址不同`);
        console.log(`   2. 合约代码已更改`);
        console.log(`   3. 构造函数参数不同`);
        return;
    }
    
    // 检查目标地址是否已有代码
    const existingCode = await ethers.provider.getCode(deployParams.targetAddress);
    if (existingCode !== "0x") {
        console.log(`\n⚠️  警告: 目标地址已有合约代码！`);
        console.log(`   地址: ${deployParams.targetAddress}`);
        console.log(`   代码长度: ${existingCode.length} 字符`);
        console.log(`   可能已经部署过了`);
        return;
    }
    
    // 估算 Gas
    console.log(`\n⛽ 估算 Gas 费用...`);
    try {
        const deployTx = await TestUSDT.getDeployTransaction(
            contractParams.name,
            contractParams.symbol,
            contractParams.decimals,
            contractParams.initialSupply,
            contractParams.owner,
            { 
                salt: deployParams.salt,
                from: deployer.address
            }
        );
        
        const gasEstimate = await ethers.provider.estimateGas(deployTx);
        const gasPrice = await ethers.provider.getFeeData();
        const estimatedCost = gasEstimate * gasPrice.gasPrice;
        
        console.log(`   预估 Gas: ${gasEstimate.toString()}`);
        console.log(`   Gas 价格: ${ethers.formatUnits(gasPrice.gasPrice, "gwei")} Gwei`);
        console.log(`   预估费用: ${ethers.formatEther(estimatedCost)} BNB`);
    } catch (error) {
        console.log(`   Gas 估算失败: ${error.message}`);
    }
    
    // 部署合约
    console.log(`\n🚀 开始部署合约...`);
    try {
        const contract = await TestUSDT.deploy(
            contractParams.name,
            contractParams.symbol,
            contractParams.decimals,
            contractParams.initialSupply,
            contractParams.owner,
            {
                salt: deployParams.salt
            }
        );
        
        console.log(`📤 部署交易已发送:`);
        console.log(`   交易哈希: ${contract.deploymentTransaction().hash}`);
        console.log(`   合约地址: ${await contract.getAddress()}`);
        
        console.log(`\n⏳ 等待交易确认...`);
        await contract.waitForDeployment();
        
        const deployedAddress = await contract.getAddress();
        console.log(`\n🎉 部署成功！`);
        console.log(`   合约地址: ${deployedAddress}`);
        console.log(`   交易哈希: ${contract.deploymentTransaction().hash}`);
        console.log(`   区块号: ${contract.deploymentTransaction().blockNumber}`);
        
        // 验证部署结果
        const isCorrectAddress = deployedAddress.toLowerCase() === deployParams.targetAddress.toLowerCase();
        console.log(`   地址验证: ${isCorrectAddress ? '✅ 完美匹配！' : '❌ 地址不匹配'}`);
        
        // 验证合约功能
        console.log(`\n🔍 验证合约功能...`);
        const name = await contract.name();
        const symbol = await contract.symbol();
        const decimals = await contract.decimals();
        const totalSupply = await contract.totalSupply();
        const owner = await contract.owner();
        
        console.log(`   名称: ${name}`);
        console.log(`   符号: ${symbol}`);
        console.log(`   小数位: ${decimals}`);
        console.log(`   总供应量: ${ethers.formatUnits(totalSupply, decimals)}`);
        console.log(`   所有者: ${owner}`);
        
        console.log(`\n✅ 合约部署和验证完成！`);
        console.log(`🎯 Vanity 地址: ${deployedAddress}`);
        console.log(`📝 BSC 浏览器: https://bscscan.com/address/${deployedAddress}`);
        
    } catch (error) {
        console.error(`\n❌ 部署失败:`, error);
        
        if (error.message.includes("insufficient funds")) {
            console.log(`💡 解决方案: 请确保账户有足够的 BNB 支付 Gas 费用`);
        } else if (error.message.includes("nonce")) {
            console.log(`💡 解决方案: 请检查账户 nonce 或等待之前的交易确认`);
        } else if (error.message.includes("gas")) {
            console.log(`💡 解决方案: 请尝试增加 Gas 限制或 Gas 价格`);
        }
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
