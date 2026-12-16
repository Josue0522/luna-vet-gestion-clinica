package com.lunavet.api.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ClinicRegistrationRequest(
        @NotBlank @Size(max = 120) String clinicName,
        @NotBlank @Size(max = 180) String administratorName,
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(min = 10, max = 72) String password) {
}
