package com.lunavet.api.auth;

import com.lunavet.api.clinic.LocalClinicResponse;
import java.util.List;

public record AuthSessionResponse(
        long userId,
        String fullName,
        String email,
        List<LocalClinicResponse> clinics,
        long activeClinicId) {
}
