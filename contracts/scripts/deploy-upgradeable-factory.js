const { ethers, upgrades } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    console.log("🚀 开始部署可升级的 GlobalWalletFactory 合约...");
    
    const [deployer] = await ethers.getSigners();
    console.log("📝 部署账户:", deployer.address);
    console.log("💰 账户余额:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH");

    // 获取合约工厂
    const GlobalWalletFactory = await ethers.getContractFactory("GlobalWalletFactory");
    
    console.log("⏳ 正在部署代理合约...");
    
    // 部署可升级合约（使用UUPS模式）
    const factory = await upgrades.deployProxy(
        GlobalWalletFactory,
        [deployer.address], // 初始化参数：masterOperator
        {
            kind: 'uups',
            initializer: 'initialize'
        }
    );

    await factory.waitForDeployment();
    
    const proxyAddress = await factory.getAddress();
    const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    const adminAddress = await upgrades.erc1967.getAdminAddress(proxyAddress);

    console.log("✅ 部署成功!");
    console.log("📍 代理合约地址:", proxyAddress);
    console.log("📍 实现合约地址:", implementationAddress);
    console.log("📍 管理员地址:", adminAddress);
    
    // 验证部署
    console.log("🔍 验证部署结果...");
    const masterOperator = await factory.masterOperator();
    const owner = await factory.owner();
    const version = await factory.version();
    const totalWallets = await factory.totalWallets();
    
    console.log("👤 主操作员:", masterOperator);
    console.log("👑 合约所有者:", owner);
    console.log("📋 合约版本:", version);
    console.log("📊 钱包总数:", totalWallets.toString());

    // 保存部署信息
    const deploymentInfo = {
        network: hre.network.name,
        chainId: (await ethers.provider.getNetwork()).chainId.toString(),
        timestamp: new Date().toISOString(),
        deployer: deployer.address,
        contracts: {
            GlobalWalletFactory: {
                proxy: proxyAddress,
                implementation: implementationAddress,
                admin: adminAddress,
                version: version,
                masterOperator: masterOperator,
                owner: owner
            }
        },
        gasUsed: {
            // 这些值会在实际部署时填入
            deployment: "待填入",
            initialization: "待填入"
        }
    };

    // 确保目录存在
    const deploymentDir = path.join(__dirname, "../deployments");
    if (!fs.existsSync(deploymentDir)) {
        fs.mkdirSync(deploymentDir, { recursive: true });
    }

    // 保存到文件
    const filename = `deployment-${hre.network.name}-${Date.now()}.json`;
    const filepath = path.join(deploymentDir, filename);
    fs.writeFileSync(filepath, JSON.stringify(deploymentInfo, null, 2));
    
    console.log("💾 部署信息已保存到:", filepath);

    // 更新最新部署信息
    const latestFilepath = path.join(deploymentDir, `latest-${hre.network.name}.json`);
    fs.writeFileSync(latestFilepath, JSON.stringify(deploymentInfo, null, 2));
    
    console.log("📄 最新部署信息已更新:", latestFilepath);

    // 如果是本地网络，等待几个区块确认
    if (hre.network.name === "localhost" || hre.network.name === "hardhat") {
        console.log("⏳ 等待区块确认...");
        await factory.deploymentTransaction().wait(1);
    }

    console.log("🎉 GlobalWalletFactory 部署完成!");
    console.log("🔗 代理合约地址:", proxyAddress);
    
    return {
        factory,
        proxyAddress,
        implementationAddress,
        adminAddress
    };
}

// 如果直接运行此脚本
if (require.main === module) {
    main()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error("❌ 部署失败:", error);
            process.exit(1);
        });
}

module.exports = main;
