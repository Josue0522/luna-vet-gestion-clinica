package com.lunavet.api.appointments;

import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("local")
@RequestMapping("/api/v1/local/scheduling")
public class LocalSchedulingConfigurationController {

    private final LocalSchedulingConfigurationService service;

    public LocalSchedulingConfigurationController(LocalSchedulingConfigurationService service) {
        this.service = service;
    }

    @GetMapping
    public SchedulingConfigurationResponse get() {
        return service.get();
    }

    @PutMapping
    public SchedulingConfigurationResponse save(@Valid @RequestBody SchedulingConfigurationRequest request) {
        return service.save(request);
    }
}
