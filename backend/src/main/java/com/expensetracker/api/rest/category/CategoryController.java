package com.expensetracker.api.rest.category;


import com.expensetracker.core.service.category.CategoryService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.api.rest.category.dto.CategoryRequest;
import com.expensetracker.api.rest.category.dto.CategoryResponse;
import com.expensetracker.common.util.PageRequestSupport;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.ws.DataChangeBroadcaster;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * REST controller for managing the authenticated user's categories.
 * Handles HTTP requests and delegates all business logic to {@link CategoryService}.
 */
@RestController
@RequestMapping("/api/categories")
public class CategoryController {

    private static final Logger logger = LoggerFactory.getLogger(CategoryController.class);

    private final CategoryService categoryService;
    private final CurrentUserResolver currentUserResolver;
    private final DataChangeBroadcaster dataChangeBroadcaster;

    /**
     * Creates the controller with its service dependencies.
     *
     * @param categoryService       service handling category business logic
     * @param currentUserResolver   resolver used to identify the authenticated user
     * @param dataChangeBroadcaster broadcaster used to push live update events over WebSocket
     */
    public CategoryController(CategoryService categoryService, CurrentUserResolver currentUserResolver,
                               DataChangeBroadcaster dataChangeBroadcaster) {
        this.categoryService = categoryService;
        this.currentUserResolver = currentUserResolver;
        this.dataChangeBroadcaster = dataChangeBroadcaster;
    }

    /**
     * Lists the authenticated user's categories.
     *
     * @param page           zero-based page index
     * @param size           page size
     * @param authentication the request's authentication
     * @return a page of {@link CategoryResponse}
     */
    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Page<CategoryResponse>> list(@RequestParam(defaultValue = "0") int page,
                                                         @RequestParam(defaultValue = "20") int size,
                                                         Authentication authentication) {
        logger.info("--Inside list method--");

        UUID userId = currentUserResolver.resolve(authentication).getId();
        Pageable pageable = PageRequestSupport.of(page, size);
        return ResponseEntity.status(HttpStatus.OK).body(categoryService.list(userId, pageable));
    }

    /**
     * Fetches a single category owned by the authenticated user.
     *
     * @param id             the category id
     * @param authentication the request's authentication
     * @return the matching {@link CategoryResponse}
     */
    @GetMapping(path = "/{id}",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CategoryResponse> get(@PathVariable UUID id, Authentication authentication) {
        logger.info("--Inside get method--");

        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.status(HttpStatus.OK).body(categoryService.get(userId, id));
    }

    /**
     * Creates a new category owned by the authenticated user.
     *
     * @param request        the category fields
     * @param authentication the request's authentication
     * @return 201 with the created {@link CategoryResponse}
     */
    @PostMapping(produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CategoryResponse> create(@Valid @RequestBody CategoryRequest request,
                                                    Authentication authentication) {
        logger.info("--Inside create method--");

        UserEntity user = currentUserResolver.resolve(authentication);
        CategoryResponse response = categoryService.create(user.getId(), request);
        dataChangeBroadcaster.notifyDataChanged(user.getEmail(), "category", "created", response.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * Updates an existing category owned by the authenticated user.
     *
     * @param id             the category id
     * @param request        the new category fields
     * @param authentication the request's authentication
     * @return the updated {@link CategoryResponse}
     */
    @PutMapping(path = "/{id}",
            produces = MediaType.APPLICATION_JSON_VALUE,
            consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<CategoryResponse> update(@PathVariable UUID id,
                                                    @Valid @RequestBody CategoryRequest request,
                                                    Authentication authentication) {
        logger.info("--Inside update method--");

        UserEntity user = currentUserResolver.resolve(authentication);
        CategoryResponse response = categoryService.update(user.getId(), id, request);
        dataChangeBroadcaster.notifyDataChanged(user.getEmail(), "category", "updated", id);
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    /**
     * Deletes a category owned by the authenticated user.
     *
     * @param id             the category id
     * @param authentication the request's authentication
     * @return 204 on success
     */
    @DeleteMapping(path = "/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id, Authentication authentication) {
        logger.info("--Inside delete method--");

        UserEntity user = currentUserResolver.resolve(authentication);
        categoryService.delete(user.getId(), id);
        dataChangeBroadcaster.notifyDataChanged(user.getEmail(), "category", "deleted", id);
        return ResponseEntity.noContent().build();
    }
}
