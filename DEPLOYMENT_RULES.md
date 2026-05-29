# GenLayer Smart Contract Deployment Rules (v0.2.16)

These are critical deployment rules that must be strictly followed when writing Python smart contracts on GenLayer. Violating any of these rules will break the build or execution on GenVM.

### R1 — Version Header
The first two lines of every contract must be exactly:
```python
# v0.2.16
# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from genlayer import *
```
Missing the `# v0.2.16` line causes the Studio environment to fall back to `v0.1.0`, resulting in errors like `Contract Queues not found` or `IdlenessPhase not found`.

> [!WARNING]
> **Sandboxed Imports Clash**
> Do **NEVER** use `import genlayer as gl` in GenLayer contracts. The virtual machine sandboxes the Python execution and automatically injects a custom `gl` object on `from genlayer import *`. Re-importing the module manually overrides this custom sandbox injection, leading to tracebacks such as `AttributeError: module 'genlayer' has no attribute 'Contract'`. Purely use `from genlayer import *`.

### R2 — Never Reassign Mappings or Arrays in `__init__`
Do **NEVER** reassign `TreeMap()` or `DynArray()` inside `__init__`. The GenVM automatically initializes these to empty structures. Reassigning them leads to `AssertionError: TreeMap <- TreeMap`. Only set scalar fields in the constructor.

### R3 — No `float` Anywhere
Floating-point numbers are not supported in public method signatures or contract storage. Use `int` or sized integers (e.g. `u256`). For monetary values, use the smallest unit of the chain (integers representing wei, where `1 GEN = 10^18 wei`).

### R4 — Restrictive Public Types
The only supported public method parameters and return types are:
*   `str`, `bool`, `bytes`, `int`
*   Sized integers (`u8..u256`, `i8..i256`)
*   `Address`
*   `DynArray[T]`
*   `TreeMap[K, V]`
*   *Forbidden:* `float`, generic `list` / `dict`, non-instantiated generics, and custom classes.

### R5 — Generic Persisted Storage
Always use `TreeMap[K,V]` or `DynArray[T]` for collections in class storage, never plain `dict` or `list`. Generics must be fully instantiated (e.g., use `TreeMap[str, u256]`, NOT just `TreeMap`).

### R6 — Main Class Entry Point
The main contract class must be named exactly `Contract` and must inherit from `gl.Contract`. Any other name will prevent GenLayer Studio from finding the deployment entry point.

### R7 — Non-Deterministic Code Wrapper
Every `gl.nondet.*` call (such as web rendering or LLM prompt execution) MUST live inside a non-deterministic block run via `gl.vm.run_nondet_unsafe(leader_fn, validator_fn)`. Never execute non-deterministic code directly in the deterministic parts of your contract.

### R8 — Local Variables for Nondet Blocks
Storage (`self.*`) is **completely inaccessible** inside non-deterministic blocks. Copy every storage value you need (e.g., URLs, descriptions) to local variables *before* defining the `leader_fn` and `validator_fn`, and close over them.

### R9 — Sized Persisted Integers
Plain `int` is not a valid persisted storage type on the blockchain. You must annotate persisted integers as `u256`, `i32`, or `bigint`. Wrap literals as `u256(0)` and perform arithmetic with them.

### R10 — Reading Leader Result in Validation
`gl.nondet.exec_prompt` returns a Python dictionary. `leader_fn` should return this dictionary directly. In `validator_fn`, re-run `leader_fn()` to compute your own result, and read the leader's proposed result through `leader_result.calldata` (after checking `isinstance(leader_result, gl.vm.Return)`).

### R11 — Verified Value-Transfer API
Outbound native GEN transfers must use the syntax:
```python
gl.get_contract_at(recipient_address).emit_transfer(value=value, on='finalized')
```
Do not use direct `gl.emit_transfer(...)` as the SDK expects contract-referenced value emission.

### R12 — Escrow Struct Alternative
Since custom struct storage layouts can be brittle across GenVM versions, represent complex data structures using parallel `TreeMap` variables keyed by a unique string ID (e.g., `deal_id: str`).
