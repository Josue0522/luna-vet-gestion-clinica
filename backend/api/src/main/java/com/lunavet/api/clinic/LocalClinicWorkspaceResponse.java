package com.lunavet.api.clinic;

import java.util.List;

public record LocalClinicWorkspaceResponse(List<LocalClinicResponse> clinics, Long activeClinicId) {
}
