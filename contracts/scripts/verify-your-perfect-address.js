const { ethers } = require("hardhat");

async function main() {
    // 您提到的完美地址
    const yourPerfectAddress = "0x55DdBEC5F7d1ED92Abd51DA325c999106a5A7955";
    const yourSalt = "0x00000000000000000000000000000000000000000000000000000001a354c5df";
    const yourSaltNumber = 7035209183;
    
    // 搜索脚本中使用的参数
    const searchParams = {
        factoryAddress: "0x2b66e9063f07AC54a59F352e92ef31310B2D5288",
        contractParams: {
            name: "Tether USDT",
            symbol: "USDT",
            decimals: 18,
            initialSupply: 1000000000,
            owner: "0x2b66e9063f07AC54a59F352e92ef31310B2D5288" // 使用工厂地址作为owner
        }
    };
    
    console.log(`🔍 验证您的完美地址`);
    console.log(`   目标地址: ${yourPerfectAddress}`);
    console.log(`   前3位: ${yourPerfectAddress.slice(0, 5)} ${yourPerfectAddress.toLowerCase().startsWith('0x55d') ? '✅' : '❌'}`);
    console.log(`   后4位: ${yourPerfectAddress.slice(-4)} ${yourPerfectAddress.toLowerCase().endsWith('7955') ? '✅' : '❌'}`);
    console.log(`   盐值: ${yourSalt}`);
    console.log(`   盐值数字: ${yourSaltNumber}`);
    
    console.log(`\n🔧 使用搜索脚本中的参数:`);
    console.log(`   工厂地址: ${searchParams.factoryAddress}`);
    console.log(`   合约参数: ${JSON.stringify(searchParams.contractParams, null, 2)}`);
    
    // 计算字节码哈希
    const TestUSDT = await ethers.getContractFactory("TestUSDT");
    const constructorArgs = [
        searchParams.contractParams.name,
        searchParams.contractParams.symbol,
        searchParams.contractParams.decimals,
        searchParams.contractParams.initialSupply,
        searchParams.contractParams.owner
    ];
    
    const encodedConstructorArgs = ethers.AbiCoder.defaultAbiCoder().encode(
        ["string", "string", "uint8", "uint256", "address"],
        constructorArgs
    );
    
    const bytecode = TestUSDT.bytecode + encodedConstructorArgs.slice(2);
    const bytecodeHash = ethers.keccak256(bytecode);
    
    console.log(`\n🔧 字节码哈希: ${bytecodeHash}`);
    
    // 计算CREATE2地址
    const predictedAddress = ethers.getCreate2Address(
        searchParams.factoryAddress,
        yourSalt,
        bytecodeHash
    );
    
    console.log(`\n🎯 地址验证结果:`);
    console.log(`   您的地址: ${yourPerfectAddress}`);
    console.log(`   计算地址: ${predictedAddress}`);
    console.log(`   匹配结果: ${yourPerfectAddress.toLowerCase() === predictedAddress.toLowerCase() ? '🎉 完美匹配！' : '❌ 不匹配'}`);
    
    if (yourPerfectAddress.toLowerCase() === predictedAddress.toLowerCase()) {
        console.log(`\n✅ 验证成功！这确实是完美的vanity地址！`);
        console.log(`\n📋 部署所需参数:`);
        console.log(`   工厂地址: ${searchParams.factoryAddress}`);
        console.log(`   盐值: ${yourSalt}`);
        console.log(`   目标地址: ${yourPerfectAddress}`);
        console.log(`   合约参数: ${JSON.stringify(searchParams.contractParams, null, 2)}`);
        
        // 检查这个地址是否需要特定的工厂合约
        console.log(`\n💡 部署说明:`);
        console.log(`   需要使用地址 ${searchParams.factoryAddress} 作为CREATE2工厂`);
        console.log(`   或者需要确保当前部署账户是 ${searchParams.factoryAddress}`);
    } else {
        console.log(`\n❌ 验证失败！可能的原因:`);
        console.log(`   1. 工厂地址不同`);
        console.log(`   2. 合约参数不同`);
        console.log(`   3. 字节码版本不同`);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
