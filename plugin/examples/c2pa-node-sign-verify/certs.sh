#!/usr/bin/env bash
# Throwaway test certificates. Fictional names, made fresh on every run, only ever in ignored output/.
# usage: certs.sh <dir>
set -euo pipefail
mkdir -p "$1" && cd "$1"
cat > ca.cnf <<'CNF'
[req]
distinguished_name = dn
prompt = no
[dn]
CN = placeholder
[ca]
default_ca = test
[test]
database = index.txt
serial = serial
new_certs_dir = .
default_md = sha256
policy = any
unique_subject = no
[any]
commonName = supplied
organizationName = optional
[v3_ca]
basicConstraints = critical,CA:TRUE
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
[v3_signer]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature
extendedKeyUsage = critical,emailProtection
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
[v3_tls_only]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature
extendedKeyUsage = critical,serverAuth
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
CNF
: > index.txt
echo 1000 > serial
key() { openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt -out "$1.key"; }
root() { key "$1"; openssl req -new -x509 -sha256 -days 3650 -key "$1.key" -subj "/O=VCR fixture, not a real organisation/CN=$2" -config ca.cnf -extensions v3_ca -out "$1.pem"; }
# issue <name> <common name> <extensions> <issuer> <start> <end>
issue() {
  key "$1"
  openssl req -new -sha256 -key "$1.key" -subj "/O=VCR fixture, not a real organisation/CN=$2" -config ca.cnf -out "$1.csr"
  openssl ca -batch -notext -config ca.cnf -extensions "$3" -cert "$4.pem" -keyfile "$4.key" -startdate "$5" -enddate "$6" -in "$1.csr" -out "$1.pem"
}
root root "VCR test root"
root otherroot "VCR unrelated test root"
issue inter "VCR test intermediate" v3_ca root 20200101000000Z 20490101000000Z
issue signer "VCR test signer" v3_signer inter 20200101000000Z 20490101000000Z
issue expired "VCR expired test signer" v3_signer inter 20200101000000Z 20210101000000Z
issue tlsonly "VCR wrong-purpose test signer" v3_tls_only inter 20200101000000Z 20490101000000Z
for name in signer expired tlsonly; do cat "$name.pem" inter.pem > "$name-chain.pem"; done
