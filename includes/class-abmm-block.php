<?php
/**
 * Gutenberg block registration for Ashbi Mega Menu.
 *
 * @package Ashbi_Mega_Menu
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class ABMM_Block {

	/**
	 * Singleton instance.
	 *
	 * @var ABMM_Block|null
	 */
	private static $instance = null;

	/**
	 * @return ABMM_Block
	 */
	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	private function __construct() {
		add_action( 'init', array( $this, 'register_block' ) );
		add_action( 'enqueue_block_editor_assets', array( $this, 'localize_block_data' ) );
	}

	/**
	 * Register the block type from the build or src directory.
	 */
	public function register_block() {
		$build_dir = ABMM_PLUGIN_DIR . 'build/blocks/mega-menu';
		$src_dir   = ABMM_PLUGIN_DIR . 'src/blocks/mega-menu';

		if ( file_exists( $build_dir . '/block.json' ) ) {
			register_block_type( $build_dir, array(
				'render_callback' => array( $this, 'render_block' ),
			) );
		} elseif ( file_exists( $src_dir . '/block.json' ) ) {
			// Development fallback — block editor script won't work without build,
			// but the server-side render callback is available.
			register_block_type( $src_dir, array(
				'render_callback' => array( $this, 'render_block' ),
			) );
		}
		// If neither exists, the block is silently unavailable.
	}

	/**
	 * Whether this render is the block editor's server-side preview request.
	 *
	 * @return bool
	 */
	private static function is_editor_preview() {
		if ( ! defined( 'REST_REQUEST' ) || ! REST_REQUEST ) {
			return false;
		}
		$route = isset( $GLOBALS['wp']->query_vars['rest_route'] ) ? (string) $GLOBALS['wp']->query_vars['rest_route'] : '';
		return false !== strpos( $route, '/block-renderer/' );
	}

	/**
	 * Server-side render callback.
	 *
	 * @param array    $attributes Block attributes.
	 * @param string   $content    Block content.
	 * @param WP_Block $block      Block instance.
	 * @return string
	 */
	public function render_block( $attributes, $content, $block ) {
		$menu_id = isset( $attributes['menuId'] ) && is_scalar( $attributes['menuId'] ) ? (string) $attributes['menuId'] : '';
		if ( '' === $menu_id ) {
			return '';
		}
		$context = function_exists( 'abmm_contextual_navigation_enabled' ) && abmm_contextual_navigation_enabled() && 'page' === ( $attributes['context'] ?? '' ) ? 'page' : '';
		$html    = ABMM_Frontend::instance()->render(
			$menu_id,
			array(
				'context' => $context,
				'look'    => is_scalar( $attributes['look'] ?? '' ) ? sanitize_key( (string) ( $attributes['look'] ?? '' ) ) : '',
				'theme'   => is_scalar( $attributes['theme'] ?? '' ) ? sanitize_key( (string) ( $attributes['theme'] ?? '' ) ) : '',
				'corners' => is_scalar( $attributes['corners'] ?? '' ) ? sanitize_key( (string) ( $attributes['corners'] ?? '' ) ) : '',
				'shadow'  => is_scalar( $attributes['shadow'] ?? '' ) ? sanitize_key( (string) ( $attributes['shadow'] ?? '' ) ) : '',
				'font'    => is_scalar( $attributes['font'] ?? '' ) ? sanitize_key( (string) ( $attributes['font'] ?? '' ) ) : '',
			)
		);
		// Wide or full width and extra CSS classes chosen in the editor live on
		// a wrapper. Without them the markup stays exactly as before. The editor
		// preview already sits inside the editor's own block wrapper.
		$has_wrapper_settings = '' !== (string) ( $attributes['align'] ?? '' ) || '' !== trim( (string) ( $attributes['className'] ?? '' ) );
		if ( '' !== $html && $has_wrapper_settings && ! self::is_editor_preview() && function_exists( 'get_block_wrapper_attributes' ) && class_exists( 'WP_Block_Supports' ) && ! empty( WP_Block_Supports::$block_to_render ) ) {
			$html = '<div ' . get_block_wrapper_attributes() . '>' . $html . '</div>';
		}
		return $html;
	}

	/**
	 * Pass available menus to the block editor so the dropdown can populate.
	 */
	public function localize_block_data() {
		$menus = ABMM_Data::instance()->get_all();

		$menu_list = array();
		foreach ( $menus as $id => $menu ) {
			$menu_list[ $id ] = array(
				'title' => $menu['title'] ?? $id,
			);
		}

		wp_localize_script(
			'ashbi-mega-menu-mega-menu-editor-script',
			'abmmBlockData',
			array(
				'menus'     => $menu_list,
				'status'    => 'ready',
				'canManage' => current_user_can( 'manage_options' ),
				'manageUrl' => admin_url( 'admin.php?page=ashbi-mega-menu' ),
				'contextualNavigation' => function_exists( 'abmm_contextual_navigation_enabled' ) && abmm_contextual_navigation_enabled(),
				// The shared kit list, as [ value, label, hint ] rows.
				'looks'     => abmmk_kit_options( 'looks' ),
				'corners'   => array_values( array_filter( abmmk_kit_options( 'corners' ), static function ( $row ) { return '' !== $row[0]; } ) ),
				'shadows'   => abmmk_kit_placement_options( 'shadows', __( "Use menu's setting", 'ashbi-mega-menu' ) ),
				'fonts'     => abmmk_kit_placement_options( 'fonts', __( "Use menu's setting", 'ashbi-mega-menu' ) ),
			)
		);
	}
}
