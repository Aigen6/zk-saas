// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

// 接口定义：企业收集合约
interface IEnterpriseCollector {
    function onNativeTokenReceived(
        uint256 amount,
        address from
    ) external;
}

// 接口定义：全局钱包工厂
interface IGlobalWalletFactory {
    function recordWalletFundsReceived(
        address enterpriseContract,
        address wallet,
        address token,
        uint256 amount,
        address from
    ) external;
    
    function recordWalletFundsCollected(
        address enterpriseContract,
        address wallet,
        address token,
        uint256 amount,
        address collector
    ) external;
    
    function recordWalletFundsWithdrawn(
        address enterpriseContract,
        address wallet,
        address token,
        uint256 amount,
        address to
    ) external;
}

/**
 * @title UserWallet
 * @dev 统一的用户钱包合约 - 支持EVM链上的Native Token和ERC20代币接收和企业收集合约事件通知
 */
contract UserWallet is ReentrancyGuard {
    // 钱包基本信息
    address public factory;          // 钱包工厂地址
    address public enterpriseCollector; // 企业收集合约地址
    bool private initialized;


    // 事件定义
    event WalletInitialized(
        address wallet,
        address enterpriseCollector
    );

    event NativeTokenReceived(
        address indexed from,
        uint256 amount
    );

    event TokenTransferred(
        address indexed token,
        address to,
        uint256 amount,
        address operator
    );


    modifier onlyInitialized() {
        require(initialized, "Wallet not initialized");
        _;
    }

    modifier onlyAuthorized() {
        require(
            msg.sender == enterpriseCollector ||
            msg.sender == factory,
            "Unauthorized access"
        );
        _;
    }

    /**
     * @dev 初始化钱包
     */
    function initialize(
        address _factory,
        address _enterpriseCollector
    ) external {
        require(!initialized, "Already initialized");
        require(_factory != address(0), "Invalid factory");
        require(_enterpriseCollector != address(0), "Invalid collector");

        factory = _factory;
        enterpriseCollector = _enterpriseCollector;
        initialized = true;

        emit WalletInitialized(address(this), _enterpriseCollector);
    }

    /**
     * @dev 接收Native Token (ETH/BNB等)
     */
    receive() external payable onlyInitialized nonReentrant {
        if (msg.value > 0) {
            _handleNativeTokenReceived(msg.sender, msg.value);
        }
    }

    /**
     * @dev fallback函数处理Native Token接收
     */
    fallback() external payable onlyInitialized nonReentrant {
        if (msg.value > 0) {
            _handleNativeTokenReceived(msg.sender, msg.value);
        }
    }

    /**
     * @dev 处理Native Token接收
     */
    function _handleNativeTokenReceived(address from, uint256 amount) private {
        emit NativeTokenReceived(from, amount);

        // 通知企业收集合约
        _notifyCollector(amount, from);
        
        // 记录到Factory (集中化事件)
        _recordFundsReceived(address(0), amount, from);
    }


    /**
     * @dev 通知企业收集合约（仅限Native Token）
     */
    function _notifyCollector(uint256 amount, address from) private {
        try IEnterpriseCollector(enterpriseCollector).onNativeTokenReceived(
            amount, from
        ) {
            // 通知成功
        } catch {
            // 通知失败，继续执行（不阻断主流程）
        }
    }

    /**
     * @dev 记录资金接收事件到Factory (集中化事件记录)
     */
    function _recordFundsReceived(address token, uint256 amount, address from) private {
        try IGlobalWalletFactory(factory).recordWalletFundsReceived(
            enterpriseCollector, // 企业合约地址
            address(this),       // 钱包地址
            token,               // 代币地址 (0x0表示原生代币)
            amount,              // 金额
            from                 // 发送方
        ) {
            // 记录成功
        } catch {
            // 记录失败，不阻断主流程
        }
    }

    /**
     * @dev 记录资金收集事件到Factory
     */
    function _recordFundsCollected(address token, uint256 amount, address collector) private {
        try IGlobalWalletFactory(factory).recordWalletFundsCollected(
            enterpriseCollector, // 企业合约地址
            address(this),       // 钱包地址
            token,               // 代币地址
            amount,              // 金额
            collector            // 收集者
        ) {
            // 记录成功
        } catch {
            // 记录失败，不阻断主流程
        }
    }

    /**
     * @dev 记录资金提现事件到Factory
     */
    function _recordFundsWithdrawn(address token, uint256 amount, address to) private {
        try IGlobalWalletFactory(factory).recordWalletFundsWithdrawn(
            enterpriseCollector, // 企业合约地址
            address(this),       // 钱包地址
            token,               // 代币地址
            amount,              // 金额
            to                   // 接收方
        ) {
            // 记录成功
        } catch {
            // 记录失败，不阻断主流程
        }
    }

    /**
     * @dev 转出Token（仅授权地址可调用）
     */
    function transferToken(
        address token,
        address to,
        uint256 amount
    ) external onlyAuthorized onlyInitialized nonReentrant {
        require(to != address(0), "Invalid recipient");
        require(amount > 0, "Invalid amount");

        if (token == address(0)) {
            require(address(this).balance >= amount, "Insufficient native balance");
            payable(to).transfer(amount);
        } else {
            require(IERC20(token).balanceOf(address(this)) >= amount, "Insufficient token balance");
            _safeTransfer(token, to, amount);
        }

        emit TokenTransferred(token, to, amount, msg.sender);
        
        // 记录到Factory (集中化事件) - 如果是收集操作
        if (to == enterpriseCollector || msg.sender == enterpriseCollector) {
            _recordFundsCollected(token, amount, msg.sender);
        } else {
            // 其他转出操作记录为提现
            _recordFundsWithdrawn(token, amount, to);
        }
    }

    /**
     * @dev 批量转出Token
     */
    function batchTransferTokens(
        address[] calldata tokens,
        address[] calldata recipients,
        uint256[] calldata amounts
    ) external onlyAuthorized onlyInitialized nonReentrant {
        require(
            tokens.length == recipients.length && 
            recipients.length == amounts.length, 
            "Array length mismatch"
        );
        
        for (uint256 i = 0; i < tokens.length; i++) {
            address token = tokens[i];
            address to = recipients[i];
            uint256 amount = amounts[i];
            
            if (to != address(0) && amount > 0) {
                if (token == address(0)) {
                    if (address(this).balance >= amount) {
                        payable(to).transfer(amount);
                        emit TokenTransferred(token, to, amount, msg.sender);
                    }
                } else {
                    if (IERC20(token).balanceOf(address(this)) >= amount) {
                        _safeTransfer(token, to, amount);
                        emit TokenTransferred(token, to, amount, msg.sender);
                    }
                }
            }
        }
    }



    /**
     * @dev 更新企业收集合约地址（仅工厂）
     */
    function updateEnterpriseCollector(address newCollector) external {
        require(msg.sender == factory, "Only factory");
        require(newCollector != address(0), "Invalid collector address");
        enterpriseCollector = newCollector;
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
     * @dev 紧急提取功能（仅工厂）
     */
    function emergencyWithdraw(address token, address to, uint256 amount) external {
        require(msg.sender == factory, "Only factory");
        require(to != address(0), "Invalid recipient");
        
        if (token == address(0)) {
            payable(to).transfer(amount);
        } else {
            _safeTransfer(token, to, amount);
        }
        
        emit TokenTransferred(token, to, amount, msg.sender);
    }
}
