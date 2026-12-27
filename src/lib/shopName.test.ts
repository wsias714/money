import { test } from "node:test";
import assert from "node:assert/strict";
import { shopName } from "./shopName.ts";

test("store names: prefixes, references, towns and ACH codes go; who took the payment is kept", () => {
  const is = (raw: string, name: string, via?: string) => assert.deepEqual(shopName(raw), via ? { name, via } : { name, via: undefined }, raw);
  is("Corner Market, Springfield, CA", "Corner Market");
  is("Klarna* harbor shoes, Columbus, OH", "Harbor shoes", "Klarna");
  is("Sp+aff* Harbor Shoes, San Franciscoca", "Harbor Shoes", "Affirm");
  is("Sp Garden Shop", "Garden Shop");
  is("TST* Green Cafe", "Green Cafe");
  is("Amazon Mktpl*1a2b3c4d5", "Amazon");
  is("Water Co Des:billpay, Id:abc123, Indn:[name]", "Water Co");
  is("Phone Service *fi 6kv4n2, Townca", "Phone Service fi");
  is("Pizza Town Ca", "Pizza Town");
  is("Purchase, Klarna* harbor.com Us, DE x", "Harbor.com Us", "Klarna");
  is("Zelle payment to, Sample Plumbing Llc, Conf# ab12cd3", "Sample Plumbing Llc", "Zelle");
  is("Afterpay X Ca", "Afterpay");
  assert.equal(shopName("Zelle Payment To").name, "Zelle Payment To");
  assert.equal(shopName("Klarna* Klarna, Columbus, OH").name, "Klarna");
  assert.equal(shopName("").name, "");
});
