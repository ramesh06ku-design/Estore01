# EStore Website Project Storage Optimization Report

Date: 26 November 2026 (Asia/Kolkata)

## Executive summary

The project occupied 10,798,315,944 bytes (10.057 GiB) across 3,377 files and 329 directories. NTFS allocated size matched the logical size for the audited files. The cause was not source code or Git history: 10,400,274,318 bytes (9.69 GiB) belonged to 33 abandoned `mongodb-memory-server` WiredTiger replica-set directories under `backend/.cache/mongodb-data`.

The abandoned test databases and other confirmed regeneratable artifacts were removed. The final dependency-free project occupies 388,405,151 bytes (370.41 MiB) across 623 files and 125 directories. Net measured disk recovery is 10,409,910,793 bytes (9.695 GiB, 96.4%). Source, tests, documentation, Git history, environment files, demo credentials, the MongoDB binary and the active `estore_local_demo` database were preserved.

## Initial storage breakdown

| Area | Bytes | Approximate size | Classification |
| --- | ---: | ---: | --- |
| Entire project | 10,798,315,944 | 10.057 GiB | Mixed |
| `backend/.cache/mongodb-data` | 10,400,274,318 | 9.69 GiB | Abandoned integration-test databases |
| `backend/.cache/local-demo-mongodb` | 322,172,762 | 307.25 MiB | Active demo database |
| `backend/.cache/mongodb-binaries` | 64,707,584 | 61.71 MiB | Required local MongoDB 7.0.24 binary |
| `backend/.cache/shutdown-driver` | 7,708,678 | 7.35 MiB | Temporary dependency used for administrative shutdown |
| Stale MongoDB logs | 1,532,804 | 1.46 MiB | Regeneratable runtime logs |
| `backend/dist` | 555,778 | 0.53 MiB | Regeneratable TypeScript output |
| Git object storage | 197,171 | 0.19 MiB | Required history; no garbage detected |
| Source, tests, configuration and documentation (excluding runtime caches and Git) | 1,093,105 | 1.04 MiB | Required project content |

No duplicate archives, coverage directory, frontend build output, Git garbage or duplicate MongoDB executables were present. No frontend application directory currently exists in the project.

## Largest 30 files before cleanup

All 30 were 104,857,600-byte (100 MiB) WiredTiger journal/preallocation files inside abandoned test replica sets.

| # | Relative path | MiB |
| ---: | --- | ---: |
| 1 | `backend/.cache/mongodb-data/26977a2a-6f84-4cc1-9fe4-c23541b7ea73/journal/WiredTigerPreplog.0000000002` | 100 |
| 2 | `backend/.cache/mongodb-data/77dc89d2-09d0-4618-a2aa-00c2a15051ea/journal/WiredTigerLog.0000000001` | 100 |
| 3 | `backend/.cache/mongodb-data/77dc89d2-09d0-4618-a2aa-00c2a15051ea/journal/WiredTigerPreplog.0000000001` | 100 |
| 4 | `backend/.cache/mongodb-data/08c280f5-9f6f-440b-85e5-7bfcac11d5f2/journal/WiredTigerLog.0000000001` | 100 |
| 5 | `backend/.cache/mongodb-data/77dc89d2-09d0-4618-a2aa-00c2a15051ea/journal/WiredTigerPreplog.0000000002` | 100 |
| 6 | `backend/.cache/mongodb-data/c7ddb950-6b80-48f3-be4e-31ac76c45feb/journal/WiredTigerLog.0000000001` | 100 |
| 7 | `backend/.cache/mongodb-data/293bc24e-d854-4fda-afa5-e79c7554d13c/journal/WiredTigerLog.0000000001` | 100 |
| 8 | `backend/.cache/mongodb-data/293bc24e-d854-4fda-afa5-e79c7554d13c/journal/WiredTigerPreplog.0000000001` | 100 |
| 9 | `backend/.cache/mongodb-data/b3bfab9f-9dcb-4db8-984c-9426819cb1fb/journal/WiredTigerLog.0000000001` | 100 |
| 10 | `backend/.cache/mongodb-data/d9e607b2-773e-42a6-ab10-36db695dcc89/journal/WiredTigerLog.0000000001` | 100 |
| 11 | `backend/.cache/mongodb-data/d9e607b2-773e-42a6-ab10-36db695dcc89/journal/WiredTigerPreplog.0000000001` | 100 |
| 12 | `backend/.cache/mongodb-data/b3bfab9f-9dcb-4db8-984c-9426819cb1fb/journal/WiredTigerPreplog.0000000001` | 100 |
| 13 | `backend/.cache/mongodb-data/b3bfab9f-9dcb-4db8-984c-9426819cb1fb/journal/WiredTigerPreplog.0000000002` | 100 |
| 14 | `backend/.cache/mongodb-data/08c280f5-9f6f-440b-85e5-7bfcac11d5f2/journal/WiredTigerPreplog.0000000001` | 100 |
| 15 | `backend/.cache/mongodb-data/d9e607b2-773e-42a6-ab10-36db695dcc89/journal/WiredTigerPreplog.0000000002` | 100 |
| 16 | `backend/.cache/mongodb-data/a891850e-20e8-48b9-bb7a-33a181a88f05/journal/WiredTigerLog.0000000001` | 100 |
| 17 | `backend/.cache/mongodb-data/3254e057-c13f-41be-8b9d-3850b7f24a81/journal/WiredTigerPreplog.0000000002` | 100 |
| 18 | `backend/.cache/mongodb-data/3254e057-c13f-41be-8b9d-3850b7f24a81/journal/WiredTigerPreplog.0000000001` | 100 |
| 19 | `backend/.cache/mongodb-data/3254e057-c13f-41be-8b9d-3850b7f24a81/journal/WiredTigerLog.0000000001` | 100 |
| 20 | `backend/.cache/mongodb-data/a891850e-20e8-48b9-bb7a-33a181a88f05/journal/WiredTigerPreplog.0000000001` | 100 |
| 21 | `backend/.cache/mongodb-data/f819216a-2475-4e27-93ca-6c3a2745b951/journal/WiredTigerPreplog.0000000002` | 100 |
| 22 | `backend/.cache/mongodb-data/c2161eea-a011-4f4a-b994-b1786c78c6b3/journal/WiredTigerLog.0000000001` | 100 |
| 23 | `backend/.cache/mongodb-data/99ac136b-3372-4705-a019-6bb04b2ef846/journal/WiredTigerPreplog.0000000002` | 100 |
| 24 | `backend/.cache/mongodb-data/99ac136b-3372-4705-a019-6bb04b2ef846/journal/WiredTigerPreplog.0000000001` | 100 |
| 25 | `backend/.cache/mongodb-data/99ac136b-3372-4705-a019-6bb04b2ef846/journal/WiredTigerLog.0000000001` | 100 |
| 26 | `backend/.cache/mongodb-data/98451175-c3f9-4b2c-a044-36221b04e0ac/journal/WiredTigerPreplog.0000000002` | 100 |
| 27 | `backend/.cache/mongodb-data/98451175-c3f9-4b2c-a044-36221b04e0ac/journal/WiredTigerPreplog.0000000001` | 100 |
| 28 | `backend/.cache/mongodb-data/c7ddb950-6b80-48f3-be4e-31ac76c45feb/journal/WiredTigerPreplog.0000000001` | 100 |
| 29 | `backend/.cache/mongodb-data/a891850e-20e8-48b9-bb7a-33a181a88f05/journal/WiredTigerPreplog.0000000002` | 100 |
| 30 | `backend/.cache/mongodb-data/fb9f6535-07e5-491e-bd9f-0663fd032005/journal/WiredTigerLog.0000000001` | 100 |

## Largest 20 directories before cleanup

| # | Relative directory | Bytes | GiB |
| ---: | --- | ---: | ---: |
| 1 | `.` | 10,798,315,944 | 10.057 |
| 2 | `backend` | 10,797,924,160 | 10.057 |
| 3 | `backend/.cache` | 10,796,406,596 | 10.055 |
| 4 | `backend/.cache/mongodb-data` | 10,400,274,318 | 9.686 |
| 5 | `backend/.cache/local-demo-mongodb` | 322,172,762 | 0.300 |
| 6 | `backend/.cache/mongodb-data/9d30da54-411e-4c11-acd4-5a460387cb47` | 317,126,397 | 0.295 |
| 7 | `backend/.cache/mongodb-data/26977a2a-6f84-4cc1-9fe4-c23541b7ea73` | 315,791,092 | 0.294 |
| 8 | `backend/.cache/mongodb-data/106167b9-8177-4a2d-8b77-27a33eb874bc` | 315,228,895 | 0.294 |
| 9 | `backend/.cache/mongodb-data/d9e607b2-773e-42a6-ab10-36db695dcc89` | 315,208,281 | 0.294 |
| 10 | `backend/.cache/mongodb-data/c3d80ddf-0918-4d71-b20a-0266fd95a833` | 315,208,005 | 0.294 |
| 11 | `backend/.cache/mongodb-data/b85816f8-91cf-44e2-8e95-ec6fe00d9144` | 315,204,081 | 0.294 |
| 12 | `backend/.cache/mongodb-data/c2161eea-a011-4f4a-b994-b1786c78c6b3` | 315,203,962 | 0.294 |
| 13 | `backend/.cache/mongodb-data/fb9f6535-07e5-491e-bd9f-0663fd032005` | 315,203,951 | 0.294 |
| 14 | `backend/.cache/mongodb-data/c7ddb950-6b80-48f3-be4e-31ac76c45feb` | 315,203,945 | 0.294 |
| 15 | `backend/.cache/mongodb-data/dfe54006-45de-45ad-b353-110886640d09` | 315,203,944 | 0.294 |
| 16 | `backend/.cache/mongodb-data/b3bfab9f-9dcb-4db8-984c-9426819cb1fb` | 315,197,602 | 0.294 |
| 17 | `backend/.cache/mongodb-data/64a9be6a-9bef-403e-aec1-41078b752909` | 315,197,598 | 0.294 |
| 18 | `backend/.cache/mongodb-data/7944bda7-e4f1-4f99-81b5-efeef43f0fcd` | 315,197,595 | 0.294 |
| 19 | `backend/.cache/mongodb-data/08c280f5-9f6f-440b-85e5-7bfcac11d5f2` | 315,197,309 | 0.294 |
| 20 | `backend/.cache/mongodb-data/f819216a-2475-4e27-93ca-6c3a2745b951` | 315,188,258 | 0.294 |

## Classification and cleanup decision

| Class | Content | Decision |
| --- | --- | --- |
| Essential source code | `backend/src`, tests, scripts and documentation | Preserved |
| Required configuration | package manifests, TypeScript/Vitest/ESLint configuration, `.env.example` | Preserved |
| Active database data | `backend/.cache/local-demo-mongodb` | Preserved; never edited manually |
| Reinstallable dependencies | `backend/node_modules` (175.41 MiB after `npm ci`) | Installed for verification, measured, then removed |
| Regeneratable outputs | `backend/dist`, coverage/build directories | `dist` removed; no coverage/build directories existed |
| Required runtime binaries | one MongoDB 7.0.24 executable (61.71 MiB) | Preserved |
| Temporary artifacts | 33 test replica sets, temporary shutdown driver, stale logs | Removed after ownership/reference checks |
| Duplicate/abandoned files | UUID-named test replica sets | Removed; no duplicate archives or binaries found |
| Sensitive credentials | `backend/.env`, local demo credentials | Preserved and ignored; backup script excludes them |
| Unknown large files | None remaining | No action required |

The first cleanup removed 10,410,071,578 bytes. Verification temporarily restored 183,930,324 bytes of dependencies and generated 555,778 bytes of build output; those and the verification log were removed afterward.

## MongoDB preservation

- Version: MongoDB 7.0.24.
- Replica set: `rs0`, single member at `127.0.0.1:27017`.
- Database: `estore_local_demo`.
- Data directory: `backend/.cache/local-demo-mongodb`.
- Executable: `backend/.cache/mongodb-binaries/mongod-x64-win32-7.0.24.exe`.
- Runtime log: `backend/.cache/local-demo-mongod.log` (regenerated when MongoDB starts and removed after clean verification shutdown).

The server was started with the existing data directory, reached writable-primary state and was stopped with MongoDB's administrative shutdown procedure. Preserved record counts were:

| Collection | Count |
| --- | ---: |
| `platformadmins` | 1 |
| `shops` | 2 |
| `shopmembers` | 3 |
| `categories` | 2 |
| `products` | 2 |
| `productvariants` | 2 |
| `inventoryitems` | 4 |
| `customers` | 1 |
| `carts` | 1 |
| `orders` | 1 |
| `plans` | 1 |

No compaction, repair, reset, restore or manual WiredTiger deletion was performed. The remaining approximately 307 MiB is normal WiredTiger data/journal allocation for the active demo database.

## Test-storage prevention

Vitest previously executed `tests/setup.ts` once per test file, creating a new explicit UUID database directory under the repository each time. Interrupted or incompletely cleaned runs accumulated 100 MiB WiredTiger journal files.

The replica-set lifecycle now uses `tests/global-setup.ts`:

- one replica set is shared by the full serial test suite;
- its database lives under the operating-system temporary directory, not the repository;
- stale test-only data is removed before startup;
- shutdown and recursive cleanup run from global teardown;
- startup failure also removes the temporary directory;
- MongoDB binary downloads remain deduplicated in the existing single cache.

`.gitignore` now covers caches, frontend/build outputs, private key formats and ZIP archives. No tests or coverage assertions were removed.

## Runtime separation plan (approval required)

The active demo database was not relocated because relocation requires explicit approval and a recoverable backup. Recommended destinations are:

```text
%LOCALAPPDATA%\EStoreWebsite\mongodb\bin
%LOCALAPPDATA%\EStoreWebsite\mongodb\data
%LOCALAPPDATA%\EStoreWebsite\logs
%TEMP%\estore-website-vitest
```

A future approved migration should: cleanly stop MongoDB, create and verify a logical backup, copy (not move) the cleanly stopped data directory, update local development documentation/scripts, start from the new directory, compare replica-set health and collection counts, verify backend connectivity, and only then remove the original runtime copy. Relocation would reduce the source folder by about 369 MiB but would not itself recover disk space unless the verified original copy were removed.

## Clean source packaging

Run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\New-SourceBackup.ps1
```

The script creates a timestamped ZIP outside the project and verifies that it excludes dependencies, build/coverage output, `.cache`, `.git`, actual environment files, credentials, private keys, logs and temporary files while retaining `.env.example`, manifests, lockfiles, source, tests and documentation. A test archive was created successfully in the OS temporary directory.

## Verification results

| Command/check | Result |
| --- | --- |
| `npm ci` | Passed; 363 packages installed from lockfile |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm run build` | Passed |
| `npm test` | Passed: 106 tests in 27 files; 166.80 seconds |
| `npm audit --omit=dev` | Passed: 0 production vulnerabilities |
| Demo MongoDB health | `rs0` writable primary; records preserved |
| `npm run dev` | Started successfully on port 4000 |
| `/api/v1/health` | HTTP 200, `alive` |
| `/api/v1/health/ready` | HTTP 200, `ready` |
| Post-verification process state | Backend and MongoDB stopped; ports 4000 and 27017 free |
| Test storage cleanup | No `backend/.cache/mongodb-data` directory remains |

`npm ci` reported 15 vulnerabilities when development dependencies were included (2 low, 10 moderate, 1 high and 2 critical), while the required production-only audit reported zero. ESLint 9.17.0 also emitted its existing end-of-support warning. No forced dependency upgrade was applied.

## Final storage state

| State | Bytes | Size |
| --- | ---: | ---: |
| Original project | 10,798,315,944 | 10.057 GiB |
| Project with restored dependencies | 572,177,774 | 545.67 MiB |
| Final project without dependencies/build/logs | 388,405,151 | 370.41 MiB |
| Active demo database within final project | 322,316,354 | 307.38 MiB |
| MongoDB executable within final project | 64,707,584 | 61.71 MiB |
| Required source/docs excluding runtime cache and Git | 1,107,214 | 1.06 MiB |
| Net measured disk recovery | 10,409,910,793 | 9.695 GiB |

Future verification begins with `npm ci`. Do not remove or copy live WiredTiger files; always stop MongoDB cleanly first. Periodically confirm that test data remains in the OS temporary directory and use the source-backup script rather than Windows Explorer's unrestricted folder compression.
