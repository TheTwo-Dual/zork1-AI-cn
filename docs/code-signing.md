# 代码签名说明

## 当前状态

`v2.3.0.0-play` 的 Windows 安装包和便携包仍是**未签名**的。仓库和 GitHub Actions 中都没有代码签名证书或私钥。

代码签名不是只改构建脚本就能完成：Windows 要消除 SmartScreen 的“未知发布者”提示，必须使用 **受公开信任的代码签名证书**，或者使用 **Microsoft Trusted Signing / Azure Trusted Signing**。这两者都需要账号、身份验证和付费/审批，无法在本地凭空生成。

当前已经完成的准备：

- `electron-builder` 已配置 SHA-256 签名和 DigiCert RFC 3161 时间戳。
- 新增 `npm run sign:check` 检查证书环境。
- 新增 `npm run dist:win:signed`，缺少证书时会在构建前直接失败，避免误发未签名包。
- 已用临时自签名证书验证签名链路：`osslsigncode` 签名成功，DigiCert 时间戳成功，带 CA 文件验证成功。自签名证书仅用于验证流程，**没有上传到 Release**。

## 可选方案

| 方案 | SmartScreen 效果 | 适用情况 |
|---|---|---|
| 不签名 | 提示“未知发布者” | 当前状态，仅适合内部测试 |
| 自签名证书 | 仍然提示未知发布者；用户需手动信任证书 | 内部测试、企业内分发 |
| OV 代码签名证书 | 新证书需要积累下载/安装信誉，期间仍可能提示 | 预算有限、可接受逐步建立信誉 |
| EV 代码签名证书 | 通常可更快获得 SmartScreen 信誉 | 面向公众发布、希望减少拦截 |
| Microsoft Trusted Signing | 由 Microsoft 托管签名，CI 集成方便 | 希望避免硬件令牌、按月付费 |
| SignPath / Certum 开源计划 | 取决于项目审核和证书类型 | 符合条件的开源项目，需要申请 |

证书价格、审核时间和 SmartScreen 行为会变化，以服务商当前政策为准。

## 方案一：PFX / P12 证书

拿到 `.pfx` 或 `.p12` 后，不要提交到仓库。设置环境变量：

```bash
export WIN_CSC_LINK=/absolute/path/to/zork-signing.pfx
export WIN_CSC_KEY_PASSWORD='证书密码'
cd app
npm run sign:check
npm run dist:win:signed
```

也可以把证书内容做 base64 后放入 `WIN_CSC_LINK`，适合 CI：

```bash
base64 -w0 zork-signing.pfx
```

`electron-builder` 会自动签名主程序、安装包和需要签名的可执行文件，并使用配置中的时间戳服务器。证书的 Subject/CN 会成为发布者名称；如果签名时报发布者名称不匹配，在 `app/package.json` 的 `build.win.signtoolOptions.publisherName` 中填入证书上的完整名称。

### GitHub Actions Secrets

在仓库 Settings → Secrets and variables → Actions 中添加：

- `WIN_CSC_LINK`：PFX 文件 base64，或证书下载地址（electron-builder 支持的形式）
- `WIN_CSC_KEY_PASSWORD`：证书密码

仓库提供了可复制的工作流模板 [windows-signed-workflow.yml](windows-signed-workflow.yml)。把它复制到 `.github/workflows/windows-signed.yml`（需要带 `workflow` 权限的 token 才能推送这个路径）。添加上述两个 Secret 后，在 Actions 页面手动运行即可；`release_tag` 留空只上传构建产物，填入已有标签则会把安装包上传到该 Release。

工作流会在 `windows-latest` 上运行类型检查、测试、签名构建，并用 `Get-AuthenticodeSignature` 检查 `Status` 必须为 `Valid`。Windows runner 使用 `signtool.exe`，不依赖 Linux 上的 `osslsigncode` 兼容层，是推荐的正式签名环境。

## 方案二：Microsoft Trusted Signing

需要先完成 Azure 订阅、Trusted Signing 账号、身份验证和证书配置文件。然后在 `app/package.json` 的 `build.win` 中加入：

```json
{
  "azureSignOptions": {
    "publisherName": "CN=你的证书主题",
    "endpoint": "https://你的区域.codesigning.azure.net",
    "certificateProfileName": "你的证书配置文件名",
    "codeSigningAccountName": "你的签名账号名",
    "fileDigest": "SHA256",
    "timestampRfc3161": "http://timestamp.acs.microsoft.com"
  }
}
```

并通过环境变量提供 Microsoft Entra ID 凭据：

```bash
export AZURE_TENANT_ID=...
export AZURE_CLIENT_ID=...
export AZURE_CLIENT_SECRET=...
```

不要把 `AZURE_CLIENT_SECRET` 写进仓库；在 CI 中使用加密 Secret。配置好以后同样运行：

```bash
cd app
npm run dist:win
```

`azureSignOptions` 存在时，`electron-builder` 会走 Trusted Signing，而不是本地 `signtool` 证书路径。

## 验证签名

Windows PowerShell：

```powershell
Get-AuthenticodeSignature .\Zork-I-CN-*.exe | Format-List Status, StatusMessage, SignerCertificate
```

期望 `Status` 为 `Valid`。更严格地验证：

```powershell
signtool verify /pa /v .\Zork-I-CN-*-Setup.exe
```

Linux 上验证已有签名：

```bash
osslsigncode verify -in Zork-I-CN-*-Setup.exe
```

如果是自签名测试证书，需要额外提供 CA 文件：

```bash
osslsigncode verify -CAfile test-cert.pem -in selfsigned-setup-signed.exe
```

## 自签名证书（仅测试）

不要用自签名证书发布给普通用户；它不会消除 SmartScreen 警告。

```bash
openssl req -x509 -newkey rsa:3072 -sha256 -days 365 -nodes \
  -keyout test-key.pem -out test-cert.pem \
  -subj "/CN=Zork I Chinese Desktop/O=Zork1-AI-CN/C=CN" \
  -addext "extendedKeyUsage=codeSigning" \
  -addext "keyUsage=digitalSignature"

openssl pkcs12 -export -out test-signing.pfx \
  -inkey test-key.pem -in test-cert.pem -passout pass:testpass

export WIN_CSC_LINK="$PWD/test-signing.pfx"
export WIN_CSC_KEY_PASSWORD=testpass
cd app
npm run dist:win:signed
```

如果 Linux 上 `electron-builder` 内置的旧版 `osslsigncode` 报 `libcrypto.so.1.1` 缺失，可以安装系统版 `osslsigncode`，或在 Windows runner 上签名。正式发布建议使用 Windows runner 或 Trusted Signing。

## Linux AppImage

AppImage 不使用 Authenticode。可以在发布目录额外生成 GPG 分离签名：

```bash
gpg --armor --detach-sign \
  --output Zork-I-CN-v2.3.0.0-play.AppImage.asc \
  Zork-I-CN-v2.3.0.0-play.AppImage
```

同时公布公钥指纹，用户才能验证签名。GPG 签名不会影响 Windows SmartScreen。

## macOS

macOS 需要 Apple Developer ID Application 证书，并使用 `notarytool` 公证。当前项目只发布 Windows 和 Linux，尚未配置 macOS 签名/公证。

## 发布检查清单

1. 确认证书来自受信任 CA，或已配置 Trusted Signing。
2. `npm run sign:check` 通过。
3. `npm run dist:win:signed` 成功。
4. `Get-AuthenticodeSignature` 显示 `Valid`，签名者和时间戳正确。
5. `npm run sbom` 生成 `release/sbom.cdx.json`。
6. CI 生成构建证明后，用 `gh attestation verify <文件> --repo <owner>/<repo>` 校验。
7. 重新生成 `SHA256SUMS.txt`。
8. 上传新资产后再更新 Release 说明，不要把未签名包和已签名包混在同一个版本里。
9. 确认 PFX、密码和 Azure Secret 没有进入 git 历史或构建日志。
