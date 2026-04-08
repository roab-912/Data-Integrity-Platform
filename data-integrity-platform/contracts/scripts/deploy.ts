import { ethers } from "ethers";
import fs from "fs";
import path from "path";

function parseArgs(): { rpcUrl: string; privateKey: string } {
  const args = process.argv.slice(2);
  let rpcUrl = "";
  let privateKey = "";

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--rpc-url" && args[i + 1]) rpcUrl = args[++i];
    if (args[i] === "--private-key" && args[i + 1]) privateKey = args[++i];
  }

  if (!rpcUrl || !privateKey) {
    console.error("Usage: npm run deploy -- --rpc-url <URL> --private-key <KEY>");
    process.exit(1);
  }

  return { rpcUrl, privateKey };
}

async function main() {
  const { rpcUrl, privateKey } = parseArgs();

  const artifactPath = path.resolve(__dirname, "../abi/DataIntegrityAnchor.json");
  if (!fs.existsSync(artifactPath)) {
    console.error("ABI not found. Run 'npm run compile' first.");
    process.exit(1);
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf-8"));
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);

  console.log(`Deploying from ${wallet.address}...`);

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(`DataIntegrityAnchor deployed at: ${address}`);
  console.log(`Set this address in anchoring.config.json under contract_address`);
}

main().catch((err) => {
  console.error("Deployment failed:", err);
  process.exit(1);
});
