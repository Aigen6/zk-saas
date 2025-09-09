const { ethers, upgrades } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    console.log("🔄 开始升级 GlobalWalletFactory 合约...");
    
    const [deployer] = await ethers.getSigners();
    console.log("📝 升级账户:", deployer.address);
    console.log("💰 账户余额:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH");

    // 读取最新部署信息
    const deploymentDir = path.join(__dirname, "../deployments");
    const latestFilepath = path.join(deploymentDir, `latest-${hre.network.name}.json`);
    
    if (!fs.existsSync(latestFilepath)) {
        throw new Error(`❌ 未找到 ${hre.network.name} 网络的部署信息文件: ${latestFilepath}`);
    }

    const deploymentInfo = JSON.parse(fs.readFileSync(latestFilepath, 'utf8'));
    const proxyAddress = deploymentInfo.contracts.GlobalWalletFactory.proxy;
    
    console.log("📍 代理合约地址:", proxyAddress);
    console.log("📋 当前版本:", deploymentInfo.contracts.GlobalWalletFactory.version);

    // 获取当前合约实例
    const currentFactory = await ethers.getContractAt("GlobalWalletFactory", proxyAddress);
    
    // 验证当前状态
    console.log("🔍 验证当前合约状态...");
    const currentVersion = await currentFactory.version();
    const currentOwner = await currentFactory.owner();
    const currentMasterOperator = await currentFactory.masterOperator();
    const currentTotalWallets = await currentFactory.totalWallets();
    
    console.log("📋 当前版本:", currentVersion);
    console.log("👑 当前所有者:", currentOwner);
    console.log("👤 当前主操作员:", currentMasterOperator);
    console.log("📊 当前钱包总数:", currentTotalWallets.toString());

    // 检查升级权限
    if (currentOwner.toLowerCase() !== deployer.address.toLowerCase()) {
        throw new Error(`❌ 权限不足: 当前账户 ${deployer.address} 不是合约所有者 ${currentOwner}`);
    }

    // 获取新的合约工厂
    const GlobalWalletFactoryV2 = await ethers.getContractFactory("GlobalWalletFactory");
    
    console.log("⏳ 正在升级合约...");
    
    // 执行升级
    const upgradedFactory = await upgrades.upgradeProxy(proxyAddress, GlobalWalletFactoryV2);
    await upgradedFactory.waitForDeployment();
    
    const newImplementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    
    console.log("✅ 升级成功!");
    console.log("📍 代理合约地址 (不变):", proxyAddress);
    console.log("📍 新实现合约地址:", newImplementationAddress);
    
    // 验证升级结果
    console.log("🔍 验证升级结果...");
    const newVersion = await upgradedFactory.version();
    const newOwner = await upgradedFactory.owner();
    const newMasterOperator = await upgradedFactory.masterOperator();
    const newTotalWallets = await upgradedFactory.totalWallets();
    
    console.log("📋 新版本:", newVersion);
    console.log("👑 所有者 (应保持不变):", newOwner);
    console.log("👤 主操作员 (应保持不变):", newMasterOperator);
    console.log("📊 钱包总数 (应保持不变):", newTotalWallets.toString());

    // 验证状态保持
    const statePreserved = 
        currentOwner === newOwner &&
        currentMasterOperator === newMasterOperator &&
        currentTotalWallets.toString() === newTotalWallets.toString();
    
    if (!statePreserved) {
        console.warn("⚠️  警告: 合约状态可能未完全保持!");
    } else {
        console.log("✅ 合约状态完全保持!");
    }

    // 保存升级信息
    const upgradeInfo = {
        network: hre.network.name,
        chainId: (await ethers.provider.getNetwork()).chainId.toString(),
        timestamp: new Date().toISOString(),
        upgrader: deployer.address,
        proxyAddress: proxyAddress,
        oldImplementation: deploymentInfo.contracts.GlobalWalletFactory.implementation,
        newImplementation: newImplementationAddress,
        oldVersion: currentVersion,
        newVersion: newVersion,
        statePreserved: statePreserved,
        preUpgradeState: {
            owner: currentOwner,
            masterOperator: currentMasterOperator,
            totalWallets: currentTotalWallets.toString()
        },
        postUpgradeState: {
            owner: newOwner,
            masterOperator: newMasterOperator,
            totalWallets: newTotalWallets.toString()
        }
    };

    // 保存升级记录
    const upgradeFilename = `upgrade-${hre.network.name}-${Date.now()}.json`;
    const upgradeFilepath = path.join(deploymentDir, upgradeFilename);
    fs.writeFileSync(upgradeFilepath, JSON.stringify(upgradeInfo, null, 2));
    
    console.log("💾 升级信息已保存到:", upgradeFilepath);

    // 更新最新部署信息
    deploymentInfo.contracts.GlobalWalletFactory.implementation = newImplementationAddress;
    deploymentInfo.contracts.GlobalWalletFactory.version = newVersion;
    deploymentInfo.lastUpgrade = {
        timestamp: upgradeInfo.timestamp,
        upgrader: upgradeInfo.upgrader,
        oldImplementation: upgradeInfo.oldImplementation,
        newImplementation: upgradeInfo.newImplementation,
        oldVersion: upgradeInfo.oldVersion,
        newVersion: upgradeInfo.newVersion
    };
    
    fs.writeFileSync(latestFilepath, JSON.stringify(deploymentInfo, null, 2));
    console.log("📄 最新部署信息已更新:", latestFilepath);

    console.log("🎉 GlobalWalletFactory 升级完成!");
    console.log("🔗 代理合约地址:", proxyAddress);
    console.log("📋 新版本:", newVersion);
    
    return {
        factory: upgradedFactory,
        proxyAddress,
        oldImplementation: deploymentInfo.contracts.GlobalWalletFactory.implementation,
        newImplementation: newImplementationAddress,
        oldVersion: currentVersion,
        newVersion: newVersion
    };
}

// 如果直接运行此脚本
if (require.main === module) {
    main()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error("❌ 升级失败:", error);
            process.exit(1);
        });
}

module.exports = main;
