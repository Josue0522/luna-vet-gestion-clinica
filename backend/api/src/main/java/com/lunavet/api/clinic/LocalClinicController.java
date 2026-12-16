package com.lunavet.api.clinic;

import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("local")
@RequestMapping("/api/v1/local/clinics")
public class LocalClinicController {

    private final LocalClinicService clinicService;

    public LocalClinicController(LocalClinicService clinicService) {
        this.clinicService = clinicService;
    }

    @GetMapping
    public LocalClinicWorkspaceResponse getWorkspace() {
        return clinicService.getWorkspace();
    }

    @PostMapping
    public ResponseEntity<LocalClinicWorkspaceResponse> create(@Valid @RequestBody CreateLocalClinicRequest request) {
        LocalClinicWorkspaceResponse workspace = clinicService.create(request);
        return ResponseEntity.created(URI.create("/api/v1/local/clinics")).body(workspace);
    }

    @PutMapping("/active")
    public LocalClinicWorkspaceResponse select(@Valid @RequestBody SelectLocalClinicRequest request) {
        return clinicService.select(request.clinicId());
    }
}
