package com.lunavet.api.owners;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record OwnerRequest(
        @NotBlank @Size(max = 180) String fullName,
        @NotBlank @Size(max = 40) String phone,
        @Size(max = 254) @Pattern(regexp = "^$|^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") String email) {
}
