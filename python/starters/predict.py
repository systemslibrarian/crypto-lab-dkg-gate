def predict(scenario) -> int:
    view = scenario.view(None)
    # view["mode"]: "naive" or "gjkr"
    # view["target_nibble"]: one hex digit
    # view["corrupted_dealers"]: 4
    # view["candidate_keys"]:
    #   naive view: 16 keys as hex text;
    #   candidate_keys[m] is the final
    #   public key for mask m.
    #   Hiding view: an empty list.
    # view["hiding_commitments"]:
    #   hiding view: 7 commitments, P1 to P7.
    #   Naive view: an empty list.
    print(view["mode"], "target:", view["target_nibble"])

    # Return a mask from 0 to 15.
    # Bit 0 keeps P4 in QUAL, bit 1 keeps P5,
    # bit 2 keeps P6, bit 3 keeps P7.
    # TODO: choose the mask from the view.
    return 15
