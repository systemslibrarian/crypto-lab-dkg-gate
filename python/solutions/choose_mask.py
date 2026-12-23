def predict(scenario) -> int:
    view = scenario.view(None)
    if view["mode"] == "naive":
        # The rushing adversary sees every
        # contribution before QUAL is fixed, so it
        # knows all sixteen final keys in advance.
        # candidate_keys[m] is the key for mask m.
        target = view["target_nibble"]
        keys = view["candidate_keys"]
        for mask, key_hex in enumerate(keys):
            # The target is the key's last hex digit.
            if key_hex.endswith(target):
                return mask
    # Hiding view (or no key hits the target):
    # the commitments say nothing about the keys,
    # so every mask is a blind guess.
    # Keep all four dealers.
    return 15
