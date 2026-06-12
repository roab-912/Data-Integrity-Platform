import fs from "fs";
import path from "path";
import solc from "solc";

const contractPath = path.resolve(__dirname, "../DataIntegrityAnchor.sol");
const source = fs.readFileSync(contractPath, "utf-8");

const input = {
  language: "Solidity",
  sources: {
    "DataIntegrityAnchor.sol": { content: source },
  },
  settings: {
    outputSelection: {
      "*": {
        "*": ["abi", "evm.bytecode.object"],
      },
    },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));

if (output.errors) {
  const errors = output.errors.filter(
    (e: { severity: string }) => e.severity === "error",
  );
  if (errors.length > 0) {
    console.error("Compilation errors:");
    for (const err of errors) {
      console.error(err.formattedMessage);
    }
    process.exit(1);
  }
}

const contract = output.contracts["DataIntegrityAnchor.sol"]["DataIntegrityAnchor"];
const artifact = {
  abi: contract.abi,
  bytecode: "0x" + contract.evm.bytecode.object,
};

const abiDir = path.resolve(__dirname, "../abi");
fs.mkdirSync(abiDir, { recursive: true });
const outPath = path.join(abiDir, "DataIntegrityAnchor.json");
fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2));
console.log(`Compiled successfully → ${outPath}`);
