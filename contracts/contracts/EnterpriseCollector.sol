// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "./UserWallet.sol";
import "./GlobalWalletFactory.sol";

/**
 * @title EnterpriseCollector
 * @dev 企业收集合约 - 极简版本，专注于资金监听和归集
 */
contract EnterpriseCollector is Initializable, OwnableUpgradeable, ReentrancyGuardUpgradeable, UUPSUpgradeable {
    
    bytes32 public enterpriseId;
    address public walletFactory;
    address public enterpriseContract; // 企业合约地址
    address public enterpriseOperator; // 企业操作员
    
    // 钱包验证映射 - 记录属于本企业的钱包
    mapping(address => bool) public isValidWallet;
    
    // 事件定义
    event EnterpriseOperatorUpdated(
        address indexed oldOperator,
        address indexed newOperator
    );

    event WalletRegistered(
        address indexed wallet,
        address indexed operator
    );

    event WalletUnregistered(
        address indexed wallet,
        address indexed operator
    );

    modifier onlyEnterpriseOperator() {
        require(
            msg.sender == enterpriseOperator || 
            msg.sender == owner(),
            "Not enterprise operator"
        );
        _;
    }

    modifier onlyValidWallet() {
        require(isValidWallet[msg.sender], "Invalid wallet");
        _;
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev 初始化函数（替代构造函数）
     */
    function initialize(
        bytes32 _enterpriseId,
        address _walletFactory,
        address _enterpriseOperator,
        address _owner
    ) public initializer {
        require(_enterpriseId != bytes32(0), "Invalid enterprise ID");
        require(_walletFactory != address(0), "Invalid wallet factory");
        require(_enterpriseOperator != address(0), "Invalid operator");
        require(_owner != address(0), "Invalid owner");
        
        __Ownable_init(_owner);
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        
        enterpriseId = _enterpriseId;
        walletFactory = _walletFactory;
        enterpriseContract = address(this);
        enterpriseOperator = _enterpriseOperator;
    }


    /**
     * @dev 注册钱包（仅企业操作员）
     */
    function registerWallet(address wallet) external onlyEnterpriseOperator {
        require(wallet != address(0), "Invalid wallet address");
        require(!isValidWallet[wallet], "Wallet already registered");
        
        isValidWallet[wallet] = true;
        emit WalletRegistered(wallet, msg.sender);
    }

    /**
     * @dev 批量注册钱包
     */
    function registerWallets(address[] calldata wallets) external onlyEnterpriseOperator {
        require(wallets.length > 0 && wallets.length <= 100, "Invalid batch size");
        
        for (uint256 i = 0; i < wallets.length; i++) {
            address wallet = wallets[i];
            if (wallet != address(0) && !isValidWallet[wallet]) {
                isValidWallet[wallet] = true;
                emit WalletRegistered(wallet, msg.sender);
            }
        }
    }

    /**
     * @dev 注销钱包（仅企业操作员）
     */
    function unregisterWallet(address wallet) external onlyEnterpriseOperator {
        require(isValidWallet[wallet], "Wallet not registered");
        
        isValidWallet[wallet] = false;
        emit WalletUnregistered(wallet, msg.sender);
    }

    /**
     * @dev 获取工厂合约地址（用于链下调用）
     */
    function getWalletFactory() external view returns (address) {
        return walletFactory;
    }

    /**
     * @dev 手动收集指定钱包的全部资金
     */
    function collectFromWallet(
        address wallet,
        address token
    ) external onlyEnterpriseOperator nonReentrant {
        // 执行收集（收集全部余额）
        _collectFromWallet(wallet, token);
    }
    
    /**
     * @dev 批量收集多个钱包的全部资金
     */
    function batchCollectFromWallets(
        address[] calldata wallets,
        address[] calldata tokens
    ) external onlyEnterpriseOperator nonReentrant {
        require(wallets.length == tokens.length, "Array length mismatch");
        require(wallets.length <= 50, "Too many wallets");
        
        for (uint256 i = 0; i < wallets.length; i++) {
            // 执行收集（收集全部余额）
            _collectFromWallet(wallets[i], tokens[i]);
        }
    }


    
    /**
     * @dev 从钱包收集全部资金
     */
    function _collectFromWallet(
        address wallet,
        address token
    ) private {
        // 直接转账到调用者（operator）地址
        UserWallet(payable(wallet)).transferToken(token, msg.sender);
    }
    



    /**
     * @dev 更新企业操作员（仅Owner）
     */
    function updateEnterpriseOperator(address newOperator) external onlyOwner {
        require(newOperator != address(0), "Invalid operator address");
        address oldOperator = enterpriseOperator;
        enterpriseOperator = newOperator;
        emit EnterpriseOperatorUpdated(oldOperator, newOperator);
    }
    
    
    
    
    /**
     * @dev 升级授权函数 (仅Owner可以升级)
     */
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}

    /**
     * @dev 获取合约版本
     */
    function version() external pure returns (string memory) {
        return "1.0.0";
    }

    /**
     * @dev 接收Native Token
     */
    receive() external payable {
        // 合约可以接收Native Token
    }
    
    /**
     * @dev fallback函数
     */
    fallback() external payable {
        // 合约可以接收Native Token
    }
}