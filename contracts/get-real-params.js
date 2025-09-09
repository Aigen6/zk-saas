const { ethers } = require("hardhat");

async function getRealParams() {
    console.log("🔍 获取真实的CREATE2参数...");
    
    // 真实参数
    const factoryAddress = "0x664a65Ed150F3E67b8d1E06b523435700886A940";
    const deployerAddress = "0x9F537216EE9AC756DfD4b117B74870C8AcAaFE63";
    
    const contractParams = {
        name: "Tether USDT",
        symbol: "USDT", 
        decimals: 18,
        initialSupply: 1000000000,
        owner: deployerAddress
    };
    
    // 获取真实的TestUSDT合约字节码
    const TestUSDT = await ethers.getContractFactory("TestUSDT");
    
    const constructorArgs = ethers.AbiCoder.defaultAbiCoder().encode(
        ["string", "string", "uint8", "uint256", "address"],
        [contractParams.name, contractParams.symbol, contractParams.decimals, contractParams.initialSupply, contractParams.owner]
    );
    
    const bytecode = TestUSDT.bytecode + constructorArgs.slice(2);
    const bytecodeHash = ethers.keccak256(bytecode);
    
    console.log("✅ 真实CREATE2参数:");
    console.log("🏭 工厂地址:", factoryAddress);
    console.log("👤 部署者地址:", deployerAddress);
    console.log("🔧 字节码哈希:", bytecodeHash);
    console.log("📋 合约参数:", JSON.stringify(contractParams, null, 2));
    
    // 测试CREATE2地址计算
    const testSalt = "0x0000000000000000000000000000000000000000000000000000000000000001";
    const testAddress = ethers.getCreate2Address(factoryAddress, testSalt, bytecodeHash);
    console.log("🧪 测试地址 (盐值=1):", testAddress);
    
    return {
        factoryAddress,
        deployerAddress,
        bytecodeHash,
        contractParams
    };
}

if (require.main === module) {
    getRealParams()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error(error);
            process.exit(1);
        });
}

module.exports = { getRealParams };

