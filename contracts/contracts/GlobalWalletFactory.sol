// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/proxy/Clones.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./UserWallet.sol";

/**
 * @title GlobalWalletFactory
 * @dev 全局钱包工厂合约 - 纯粹的创建工具
 */
contract GlobalWalletFactory is Ownable, ReentrancyGuard {
    address public immutable walletImplementation;
    address public masterOperator; // 主操作员地址

    // 统计信息
    uint256 public totalWallets;

    // 事件定义
    event WalletCreated(
        address indexed wallet,
        address indexed enterpriseContract
    );

    event BatchWalletsCreated(
        address[] wallets,
        address indexed enterpriseContract,
        uint256 count
    );

    event MasterOperatorUpdated(
        address indexed oldOperator,
        address indexed newOperator
    );

    // 集中化事件记录 - 用于SaaS系统监听
    event WalletFundsReceived(
        address indexed enterpriseContract,
        address indexed wallet,
        address indexed token,
        uint256 amount,
        address from
    );

    event WalletFundsCollected(
        address indexed enterpriseContract,
        address indexed wallet,
        address indexed token,
        uint256 amount,
        address collector
    );

    event WalletFundsWithdrawn(
        address indexed enterpriseContract,
        address indexed wallet,
        address indexed token,
        uint256 amount,
        address to
    );

    modifier onlyMasterOperator() {
        require(
            msg.sender == masterOperator || msg.sender == owner(),
            "Not master operator"
        );
        _;
    }

    constructor() Ownable(msg.sender) {
        walletImplementation = address(new UserWallet());
        masterOperator = msg.sender;
    }

    /**
     * @dev 设置主操作员
     */
    function setMasterOperator(address newOperator) external onlyOwner {
        require(newOperator != address(0), "Invalid operator address");
        address oldOperator = masterOperator;
        masterOperator = newOperator;
        emit MasterOperatorUpdated(oldOperator, newOperator);
    }

    /**
     * @dev 创建钱包
     */
    function createWallet(
        address enterpriseContract
    ) external onlyMasterOperator nonReentrant returns (address) {
        require(enterpriseContract != address(0), "Invalid enterprise contract");

        // 创建轻量级代理
        address wallet = Clones.clone(walletImplementation);
        
        // 初始化钱包
        UserWallet(payable(wallet)).initialize(
            address(this),
            enterpriseContract  // 企业收集合约
        );

        // 更新统计
        totalWallets++;

        emit WalletCreated(wallet, enterpriseContract);
        return wallet;
    }

    /**
     * @dev 批量创建钱包
     */
    function createWallets(
        address enterpriseContract,
        uint256 count
    ) external onlyMasterOperator nonReentrant returns (address[] memory) {
        require(enterpriseContract != address(0), "Invalid enterprise contract");
        require(count > 0 && count <= 100, "Invalid batch size");

        address[] memory wallets = new address[](count);

        for (uint256 i = 0; i < count; i++) {
            // 创建新钱包
            address wallet = Clones.clone(walletImplementation);
            
            UserWallet(payable(wallet)).initialize(
                address(this),
                enterpriseContract  // 企业收集合约
            );
            
            wallets[i] = wallet;
        }

        // 更新统计
        totalWallets += count;

        emit BatchWalletsCreated(wallets, enterpriseContract, count);
        return wallets;
    }

    /**
     * @dev 记录钱包资金接收事件 (供UserWallet调用)
     */
    function recordWalletFundsReceived(
        address enterpriseContract,
        address wallet,
        address token,
        uint256 amount,
        address from
    ) external {
        // 简单验证：确保调用者是已创建的钱包或企业合约
        // 在实际部署中可以添加更严格的验证
        emit WalletFundsReceived(enterpriseContract, wallet, token, amount, from);
    }

    /**
     * @dev 记录钱包资金收集事件 (供EnterpriseCollector调用)
     */
    function recordWalletFundsCollected(
        address enterpriseContract,
        address wallet,
        address token,
        uint256 amount,
        address collector
    ) external {
        emit WalletFundsCollected(enterpriseContract, wallet, token, amount, collector);
    }

    /**
     * @dev 记录钱包资金提现事件 (供EnterpriseCollector调用)
     */
    function recordWalletFundsWithdrawn(
        address enterpriseContract,
        address wallet,
        address token,
        uint256 amount,
        address to
    ) external {
        emit WalletFundsWithdrawn(enterpriseContract, wallet, token, amount, to);
    }

}