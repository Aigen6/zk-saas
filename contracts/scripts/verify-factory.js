const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    console.log("🔍 开始验证 GlobalWalletFactory 合约...");
    
    const [signer] = await ethers.getSigners();
    console.log("📝 验证账户:", signer.address);

    // 读取最新部署信息
    const deploymentDir = path.join(__dirname, "../deployments");
    const latestFilepath = path.join(deploymentDir, `latest-${hre.network.name}.json`);
    
    if (!fs.existsSync(latestFilepath)) {
        throw new Error(`❌ 未找到 ${hre.network.name} 网络的部署信息文件: ${latestFilepath}`);
    }

    const deploymentInfo = JSON.parse(fs.readFileSync(latestFilepath, 'utf8'));
    const proxyAddress = deploymentInfo.contracts.GlobalWalletFactory.proxy;
    
    console.log("📍 验证代理合约:", proxyAddress);

    // 获取合约实例
    const factory = await ethers.getContractAt("GlobalWalletFactory", proxyAddress);
    
    console.log("\n📊 === 基本信息验证 ===");
    try {
        // 检查合约是否存在
        const code = await ethers.provider.getCode(proxyAddress);
        if (code === '0x') {
            console.error("❌ 合约不存在或未部署");
            return false;
        }
        console.log("✅ 合约代码存在");

        const version = await factory.version();
        const owner = await factory.owner();
        const masterOperator = await factory.masterOperator();
        const totalWallets = await factory.totalWallets();
        const walletImplementation = await factory.walletImplementation();
        
        console.log("✅ 合约版本:", version);
        console.log("✅ 合约所有者:", owner);
        console.log("✅ 主操作员:", masterOperator);
        console.log("✅ 钱包总数:", totalWallets.toString());
        console.log("✅ 钱包实现地址:", walletImplementation);
    } catch (error) {
        console.error("❌ 基本信息验证失败:", error.message);
        console.log("💡 提示: 如果是hardhat网络，请确保合约已部署且网络未重启");
        return false;
    }

    console.log("\n🔐 === 权限验证 ===");
    try {
        // 测试只读函数
        const testEnterpriseContract = "0x1234567890123456789012345678901234567890";
        const testUserId = "test-user-001";
        
        const predictedAddress = await factory.predictDeterministicWallet(testEnterpriseContract, testUserId);
        console.log("✅ 地址预测功能正常:", predictedAddress);
        
        const isDeployed = await factory.isDeterministicWalletDeployed(testEnterpriseContract, testUserId);
        console.log("✅ 部署状态检查功能正常:", isDeployed);
        
        // 检查注册表状态
        const isValidWallet = await factory.isValidWallet(predictedAddress);
        const isValidEnterprise = await factory.isValidEnterpriseContract(testEnterpriseContract);
        console.log("✅ 钱包注册表功能正常:", isValidWallet);
        console.log("✅ 企业合约注册表功能正常:", isValidEnterprise);
        
    } catch (error) {
        console.error("❌ 权限验证失败:", error.message);
        return false;
    }

    console.log("\n🧪 === 功能完整性验证 ===");
    try {
        // 验证合约接口完整性
        const requiredFunctions = [
            'initialize',
            'setMasterOperator',
            'registerEnterpriseContract',
            'unregisterEnterpriseContract',
            'createDeterministicWallet',
            'createDeterministicWallets',
            'predictDeterministicWallet',
            'isDeterministicWalletDeployed',
            'recordWalletFundsReceived',
            'recordWalletFundsCollected',
            'recordWalletFundsWithdrawn',
            'version'
        ];
        
        for (const funcName of requiredFunctions) {
            if (typeof factory[funcName] === 'function') {
                console.log(`✅ ${funcName} 函数存在`);
            } else {
                console.error(`❌ ${funcName} 函数缺失`);
                return false;
            }
        }
        
    } catch (error) {
        console.error("❌ 功能完整性验证失败:", error.message);
        return false;
    }

    console.log("\n📈 === 事件验证 ===");
    try {
        // 获取合约的事件过滤器
        const eventFilters = [
            factory.filters.WalletCreated(),
            factory.filters.BatchWalletsCreated(),
            factory.filters.MasterOperatorUpdated(),
            factory.filters.EnterpriseContractRegistered(),
            factory.filters.EnterpriseContractUnregistered(),
            factory.filters.WalletFundsReceived(),
            factory.filters.WalletFundsCollected(),
            factory.filters.WalletFundsWithdrawn()
        ];
        
        console.log("✅ 所有事件过滤器创建成功");
        console.log("✅ 事件数量:", eventFilters.length);
        
    } catch (error) {
        console.error("❌ 事件验证失败:", error.message);
        return false;
    }

    console.log("\n🎉 === 验证完成 ===");
    console.log("✅ GlobalWalletFactory 合约验证通过!");
    console.log("🔗 代理合约地址:", proxyAddress);
    console.log("📋 合约版本:", await factory.version());
    
    return true;
}

// 如果直接运行此脚本
if (require.main === module) {
    main()
        .then((success) => {
            if (success) {
                console.log("🎊 验证成功完成!");
                process.exit(0);
            } else {
                console.log("💥 验证失败!");
                process.exit(1);
            }
        })
        .catch((error) => {
            console.error("❌ 验证过程出错:", error);
            process.exit(1);
        });
}

module.exports = main;
