package com.lunavet.api.owners;

import java.time.OffsetDateTime;

public record OwnerResponse(
        long id,
        String fullName,
        String phone,
        String email,
        long petCount,
        OffsetDateTime createdAt) {
}
