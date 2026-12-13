def predict(scenario) -> int:
    view = scenario.view(None)
    if view["mode"] == "naive":
        target = view["target_nibble"]
        for mask, key_hex in enumerate(view["candidate_keys"]):
            if key_hex.endswith(target):
                return mask
    return 15
