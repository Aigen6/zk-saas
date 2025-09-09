// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/proxy/Clones.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "./UserWallet.sol";

/**
 * @title GlobalWalletFactory
 * @dev 全局钱包工厂合约 - 纯粹的创建工具
 */
contract GlobalWalletFactory is Initializable, OwnableUpgradeable, ReentrancyGuardUpgradeable, UUPSUpgradeable {
    address public walletImplementation;
    address public masterOperator; // 主操作员地址


    // 事件定义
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

    modifier onlyMasterOperator() {
        require(
            msg.sender == masterOperator || msg.sender == owner(),
            "Not master operator"
        );
        _;
    }



    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev 初始化函数（替代构造函数）
     */
    function initialize(address _masterOperator) public initializer {
        require(_masterOperator != address(0), "Invalid master operator");
        
        __Ownable_init(_masterOperator);
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        
        walletImplementation = address(new UserWallet());
        masterOperator = _masterOperator;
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
     * @dev 为用户创建确定性地址钱包（跨链相同地址）
     * @param enterpriseContract 企业收集合约地址
     * @param userId 用户ID（用于生成salt）
     */
    function createDeterministicWallet(
        address enterpriseContract,
        string calldata userId
    ) external onlyMasterOperator nonReentrant returns (address) {
        require(enterpriseContract != address(0), "Invalid enterprise contract");
        require(bytes(userId).length > 0, "Invalid user ID");

        // 使用用户ID和企业合约地址生成salt，确保跨链一致性
        bytes32 salt = keccak256(abi.encodePacked(userId, enterpriseContract));
        
        // 使用CREATE2创建确定性地址
        address wallet = Clones.cloneDeterministic(walletImplementation, salt);
        
        // 初始化钱包
        UserWallet(payable(wallet)).initialize(
            address(this),
            enterpriseContract
        );

        return wallet;
    }

    /**
     * @dev 预测用户的确定性钱包地址（无需部署）
     * @param enterpriseContract 企业收集合约地址
     * @param userId 用户ID
     */
    function predictDeterministicWallet(
        address enterpriseContract,
        string calldata userId
    ) external view returns (address) {
        require(enterpriseContract != address(0), "Invalid enterprise contract");
        require(bytes(userId).length > 0, "Invalid user ID");

        bytes32 salt = keccak256(abi.encodePacked(userId, enterpriseContract));
        return Clones.predictDeterministicAddress(walletImplementation, salt, address(this));
    }

    /**
     * @dev 检查确定性钱包是否已部署
     * @param enterpriseContract 企业收集合约地址
     * @param userId 用户ID
     */
    function isDeterministicWalletDeployed(
        address enterpriseContract,
        string calldata userId
    ) external view returns (bool) {
        address predicted = this.predictDeterministicWallet(enterpriseContract, userId);
        return _isContract(predicted);
    }

    /**
     * @dev 检查地址是否为合约
     */
    function _isContract(address account) internal view returns (bool) {
        uint256 size;
        assembly {
            size := extcodesize(account)
        }
        return size > 0;
    }


    /**
     * @dev 批量创建确定性地址钱包
     * @param enterpriseContract 企业收集合约地址
     * @param userIds 用户ID数组
     */
    function createDeterministicWallets(
        address enterpriseContract,
        string[] calldata userIds
    ) external onlyMasterOperator nonReentrant returns (address[] memory) {
        require(enterpriseContract != address(0), "Invalid enterprise contract");
        require(userIds.length > 0 && userIds.length <= 100, "Invalid batch size");

        address[] memory wallets = new address[](userIds.length);

        for (uint256 i = 0; i < userIds.length; i++) {
            require(bytes(userIds[i]).length > 0, "Invalid user ID");
            
            bytes32 salt = keccak256(abi.encodePacked(userIds[i], enterpriseContract));
            address wallet = Clones.cloneDeterministic(walletImplementation, salt);
            
            UserWallet(payable(wallet)).initialize(
                address(this),
                enterpriseContract
            );
            
            
            wallets[i] = wallet;
        }

        return wallets;
    }

    /**
     * @dev 记录钱包Native Token接收事件 (仅供已注册的钱包调用)
     * 注意：ERC20代币通过监听代币合约的Transfer事件，不需要此函数
     */
    function recordNativeTokenReceived(
        address enterpriseContract,
        address wallet,
        uint256 amount,
        address from
    ) external {
        // 验证调用者就是钱包本身
        require(msg.sender == wallet, "Caller must be the wallet itself");
        
        emit WalletFundsReceived(enterpriseContract, wallet, address(0), amount, from);
    }


    /**
     * @dev 升级授权函数 (仅Owner可以升级)
     */
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}

    /**
     * @dev 获取合约版本
     */
    function version() external pure returns (string memory) {
        return "2.0.0";
    }

}