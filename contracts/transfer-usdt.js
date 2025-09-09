const { ethers } = require("hardhat");

async function transferUSDT() {
    console.log("🚀 开始USDT转账...");
    
    // 获取部署者账户
    const [deployer] = await ethers.getSigners();
    console.log(`📝 发送者地址: ${deployer.address}`);
    
    // USDT合约地址
    const usdtAddress = "0x55dE1f1a3c39a87b89e934AC80ec3bd3c0440955";
    const recipientAddress = "0xA0375F918cc60398bB0eAb4877666748BF39ebd9";
    const transferAmount = "2134457.8"; // 213.44578万
    
    console.log(`📋 转账详情:`);
    console.log(`   USDT合约: ${usdtAddress}`);
    console.log(`   接收地址: ${recipientAddress}`);
    console.log(`   转账金额: ${transferAmount} USDT`);
    
    // 连接到USDT合约
    const TestUSDT = await ethers.getContractFactory("TestUSDT");
    const usdt = TestUSDT.attach(usdtAddress);
    
    // 检查发送者余额
    const senderBalance = await usdt.balanceOf(deployer.address);
    const decimals = await usdt.decimals();
    console.log(`💰 发送者余额: ${ethers.formatUnits(senderBalance, decimals)} USDT`);
    
    // 转换转账金额
    const transferAmountWei = ethers.parseUnits(transferAmount, decimals);
    console.log(`🔢 转账金额 (Wei): ${transferAmountWei.toString()}`);
    
    // 检查余额是否足够
    if (senderBalance < transferAmountWei) {
        console.error(`❌ 余额不足！需要 ${transferAmount} USDT，但只有 ${ethers.formatUnits(senderBalance, decimals)} USDT`);
        return;
    }
    
    try {
        // 执行转账
        console.log(`\n🚀 执行转账...`);
        const transferTx = await usdt.transfer(recipientAddress, transferAmountWei, {
            gasLimit: 100000 // 设置Gas限制
        });
        
        console.log(`⏳ 等待交易确认... 哈希: ${transferTx.hash}`);
        const receipt = await transferTx.wait();
        
        console.log(`✅ 转账成功！`);
        console.log(`   交易哈希: ${receipt.hash}`);
        console.log(`   Gas 使用: ${receipt.gasUsed.toString()}`);
        console.log(`   区块号: ${receipt.blockNumber}`);
        
        // 验证转账结果
        console.log(`\n🔍 验证转账结果...`);
        const newSenderBalance = await usdt.balanceOf(deployer.address);
        const recipientBalance = await usdt.balanceOf(recipientAddress);
        
        console.log(`✅ 转账后余额:`);
        console.log(`   发送者余额: ${ethers.formatUnits(newSenderBalance, decimals)} USDT`);
        console.log(`   接收者余额: ${ethers.formatUnits(recipientBalance, decimals)} USDT`);
        
        // 生成转账摘要
        const transferInfo = {
            network: "BSC",
            timestamp: new Date().toISOString(),
            contract: usdtAddress,
            from: deployer.address,
            to: recipientAddress,
            amount: transferAmount,
            amountWei: transferAmountWei.toString(),
            txHash: receipt.hash,
            blockNumber: receipt.blockNumber,
            gasUsed: receipt.gasUsed.toString()
        };
        
        console.log(`\n📋 转账摘要:`);
        console.log(JSON.stringify(transferInfo, null, 2));
        
        console.log(`\n🎉 USDT转账完成！`);
        console.log(`🔗 在BSCScan查看: https://bscscan.com/tx/${receipt.hash}`);
        
    } catch (error) {
        console.error(`❌ 转账失败:`, error.message);
        throw error;
    }
}

if (require.main === module) {
    transferUSDT()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error(error);
            process.exit(1);
        });
}

module.exports = { transferUSDT };

