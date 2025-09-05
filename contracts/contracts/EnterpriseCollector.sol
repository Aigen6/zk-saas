// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./UserWallet.sol";
import "./GlobalWalletFactory.sol";

/**
 * @title EnterpriseCollector
 * @dev 企业收集合约 - 极简版本，专注于资金监听和归集
 */
contract EnterpriseCollector is Ownable, ReentrancyGuard {
    
    bytes32 public immutable enterpriseId;
    address public immutable walletFactory;
    address public enterpriseOperator; // 企业操作员
    
    // 收集统计
    mapping(address => uint256) public totalCollectedByToken; // 每种Token总收集量
    
    // 统计信息
    uint256 public totalCollections;
    uint256 public lastGlobalCollectionTime;
    
    // 事件定义
    event NativeTokenReceived(
        address indexed wallet,
        uint256 amount,
        address from,
        uint256 timestamp
    );
    
    event FundsCollected(
        address indexed wallet,
        address indexed token,
        uint256 amount,
        address collector,
        uint256 timestamp
    );
    
    event BatchCollectionExecuted(
        address[] wallets,
        address[] tokens,
        uint256[] amounts,
        uint256 totalAmount,
        address executor
    );
    
    event FundsWithdrawn(
        address indexed token,
        address indexed to,
        uint256 amount,
        address operator
    );
    
    event EnterpriseOperatorUpdated(
        address indexed oldOperator,
        address indexed newOperator
    );

    modifier onlyEnterpriseOperator() {
        require(
            msg.sender == enterpriseOperator || 
            msg.sender == owner(),
            "Not enterprise operator"
        );
        _;
    }

    constructor(
        bytes32 _enterpriseId,
        address _walletFactory,
        address _enterpriseOperator
    ) Ownable(msg.sender) {
        require(_enterpriseId != bytes32(0), "Invalid enterprise ID");
        require(_walletFactory != address(0), "Invalid wallet factory");
        require(_enterpriseOperator != address(0), "Invalid operator");
        
        enterpriseId = _enterpriseId;
        walletFactory = _walletFactory;
        enterpriseOperator = _enterpriseOperator;
    }

    /**
     * @dev 钱包合约回调：接收到Native Token时触发（仅记录）
     */
    function onNativeTokenReceived(
        uint256 amount,
        address from
    ) external {
        // 简单记录，不验证钱包归属（通过事件可以追踪）
        emit NativeTokenReceived(msg.sender, amount, from, block.timestamp);
    }

    /**
     * @dev 请求创建钱包（需要通过masterOperator在Factory中创建）
     */
    function requestCreateWallet() external view onlyEnterpriseOperator returns (address factoryAddress, address thisContract) {
        // 返回工厂地址和本合约地址，供链下系统调用Factory
        return (walletFactory, address(this));
    }

    /**
     * @dev 获取工厂合约地址（用于链下调用）
     */
    function getWalletFactory() external view returns (address) {
        return walletFactory;
    }

    /**
     * @dev 手动收集指定钱包的资金
     */
    function collectFromWallet(
        address wallet,
        address token,
        uint256 amount
    ) external onlyEnterpriseOperator nonReentrant {
        // 检查余额
        uint256 balance = _getWalletTokenBalance(wallet, token);
        require(balance >= amount, "Insufficient balance");
        
        // 执行收集
        _collectFromWallet(wallet, token, amount);
    }
    
    /**
     * @dev 批量收集多个钱包的资金
     */
    function batchCollectFromWallets(
        address[] calldata wallets,
        address[] calldata tokens,
        uint256[] calldata amounts
    ) external onlyEnterpriseOperator nonReentrant {
        require(
            wallets.length == tokens.length && 
            tokens.length == amounts.length,
            "Array length mismatch"
        );
        require(wallets.length <= 50, "Too many wallets");
        
        uint256 totalAmount = 0;
        
        for (uint256 i = 0; i < wallets.length; i++) {
            uint256 balance = _getWalletTokenBalance(wallets[i], tokens[i]);
            if (balance < amounts[i]) continue;
            
            // 执行收集
            _collectFromWallet(wallets[i], tokens[i], amounts[i]);
            totalAmount += amounts[i];
        }
        
        emit BatchCollectionExecuted(wallets, tokens, amounts, totalAmount, msg.sender);
    }

    /**
     * @dev 收集钱包的全部余额
     */
    function collectAllFromWallet(
        address wallet,
        address token
    ) external onlyEnterpriseOperator nonReentrant {
        uint256 balance = _getWalletTokenBalance(wallet, token);
        require(balance > 0, "No balance to collect");
        
        // 执行收集
        _collectFromWallet(wallet, token, balance);
    }

    /**
     * @dev 批量收集多个钱包的全部余额
     */
    function batchCollectAllFromWallets(
        address[] calldata wallets,
        address token
    ) external onlyEnterpriseOperator nonReentrant {
        require(wallets.length <= 50, "Too many wallets");
        
        uint256 totalAmount = 0;
        address[] memory tokens = new address[](wallets.length);
        uint256[] memory amounts = new uint256[](wallets.length);
        
        for (uint256 i = 0; i < wallets.length; i++) {
            uint256 balance = _getWalletTokenBalance(wallets[i], token);
            if (balance == 0) {
                amounts[i] = 0;
                tokens[i] = token;
                continue;
            }
            
            // 执行收集
            _collectFromWallet(wallets[i], token, balance);
            totalAmount += balance;
            amounts[i] = balance;
            tokens[i] = token;
        }
        
        emit BatchCollectionExecuted(wallets, tokens, amounts, totalAmount, msg.sender);
    }
    
    /**
     * @dev 从钱包收集资金
     */
    function _collectFromWallet(
        address wallet,
        address token,
        uint256 amount
    ) private {
        // 调用钱包转账函数，收集到本合约
        UserWallet(payable(wallet)).transferToken(token, address(this), amount);
        
        // 更新统计
        totalCollectedByToken[token] += amount;
        totalCollections++;
        lastGlobalCollectionTime = block.timestamp;
        
        emit FundsCollected(wallet, token, amount, msg.sender, block.timestamp);
    }
    
    /**
     * @dev 获取钱包Token余额（内部使用，直接链上查询）
     */
    function _getWalletTokenBalance(address wallet, address token) private view returns (uint256) {
        if (token == address(0)) {
            return wallet.balance;
        } else {
            return IERC20(token).balanceOf(wallet);
        }
    }


    /**
     * @dev Operator提取合约中的资金
     */
    function withdrawFunds(
        address token,
        address to,
        uint256 amount
    ) external onlyEnterpriseOperator nonReentrant {
        require(to != address(0), "Invalid recipient");
        require(amount > 0, "Invalid amount");
        
        if (token == address(0)) {
            // 提取Native Token
            require(address(this).balance >= amount, "Insufficient native balance");
            payable(to).transfer(amount);
        } else {
            // 提取ERC20 Token
            require(IERC20(token).balanceOf(address(this)) >= amount, "Insufficient token balance");
            _safeTransfer(token, to, amount);
        }
        
        emit FundsWithdrawn(token, to, amount, msg.sender);
    }
    
    /**
     * @dev Operator提取合约中指定Token的全部资金
     */
    function withdrawAllFunds(
        address token,
        address to
    ) external onlyEnterpriseOperator nonReentrant {
        require(to != address(0), "Invalid recipient");
        
        uint256 balance;
        if (token == address(0)) {
            // 提取全部Native Token
            balance = address(this).balance;
            require(balance > 0, "No native balance");
            payable(to).transfer(balance);
        } else {
            // 提取全部ERC20 Token
            balance = IERC20(token).balanceOf(address(this));
            require(balance > 0, "No token balance");
            _safeTransfer(token, to, balance);
        }
        
        emit FundsWithdrawn(token, to, balance, msg.sender);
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
     * @dev 获取企业收集统计
     */
    function getEnterpriseStats() external view returns (
        uint256 totalCollectionsCount,
        uint256 lastGlobalCollection
    ) {
        totalCollectionsCount = totalCollections;
        lastGlobalCollection = lastGlobalCollectionTime;
    }

    /**
     * @dev 获取Token总收集量
     */
    function getTotalCollectedByToken(address token) external view returns (uint256) {
        return totalCollectedByToken[token];
    }
    
    
    /**
     * @dev 安全转账函数 - 兼容TRON USDT等没有返回值的代币
     */
    function _safeTransfer(address token, address to, uint256 amount) private {
        // 使用低级调用来处理没有返回值的代币合约
        bytes memory data = abi.encodeWithSelector(0xa9059cbb, to, amount); // transfer(address,uint256)
        
        (bool success, bytes memory returndata) = token.call(data);
        
        // 检查调用是否成功
        require(success, "Token transfer failed");
        
        // 如果有返回数据，检查返回值是否为true
        if (returndata.length > 0) {
            require(abi.decode(returndata, (bool)), "Token transfer returned false");
        }
        // 如果没有返回数据（如TRON USDT），只要调用成功就认为转账成功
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