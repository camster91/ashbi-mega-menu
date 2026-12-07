<?php
/**
 * "Use as my main menu": show an Ashbi menu wherever the theme draws its main
 * menu, by swapping it in as the page is built. The theme's settings, menus and
 * templates are never changed, so undo is instant and complete.
 *
 * @package Ashbi_Mega_Menu
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class ABMM_Main_Menu {

	/**
	 * Option holding the choice: menu_id, type, location, set_at, set_by. Not autoloaded.
	 */
	const OPTION = 'abmm_main_menu';

	/**
	 * Classic theme menu locations that mean "main menu", in pick order.
	 */
	const CLASSIC_LOCATIONS = array( 'primary', 'main', 'header', 'menu-1', 'main-menu', 'primary-menu' );

	/**
	 * @var ABMM_Main_Menu|null
	 */
	private static $instance = null;

	/**
	 * Header-area answers per template-part slug, for this request.
	 *
	 * @var array<string,bool>
	 */
	private $header_parts = array();

	/**
	 * @return ABMM_Main_Menu
	 */
	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * Public so tests can start from a clean request; the plugin uses instance().
	 */
	public function __construct() {
	}

	/**
	 * Where the theme draws its main menu.
	 *
	 * @return array{type:string, location:string, label:string} type is classic, block or '' (none found).
	 */
	public function target() {
		$none   = array(
			'type'     => '',
			'location' => '',
			'label'    => '',
		);
		$target = $none;
		if ( $this->builder_header() ) {
			$target = $none;
		} elseif ( function_exists( 'wp_is_block_theme' ) && wp_is_block_theme() ) {
			if ( $this->header_has_navigation() ) {
				$target = array(
					'type'     => 'block',
					'location' => 'header',
					'label'    => __( 'the Navigation block in your Header', 'ashbi-mega-menu' ),
				);
			}
		} else {
			$locations = function_exists( 'get_registered_nav_menus' ) ? (array) get_registered_nav_menus() : array();
			foreach ( self::CLASSIC_LOCATIONS as $location ) {
				if ( isset( $locations[ $location ] ) ) {
					$target = array(
						'type'     => 'classic',
						'location' => $location,
						/* translators: %s: the theme's name for its menu location, such as "Primary". */
						'label'    => sprintf( __( 'your theme\'s “%s” menu', 'ashbi-mega-menu' ), (string) $locations[ $location ] ),
					);
					break;
				}
			}
		}
		/**
		 * Filters where "Use as my main menu" puts the menu.
		 *
		 * Return type '' to hide the button, or a classic location the theme
		 * really prints in its header.
		 *
		 * @param array $target { type: classic|block|'', location, label }.
		 */
		$target = apply_filters( 'abmm_main_menu_target', $target );
		if ( ! is_array( $target ) || ! in_array( $target['type'] ?? '', array( 'classic', 'block', '' ), true ) ) {
			return $none;
		}
		return array(
			'type'     => (string) $target['type'],
			'location' => '' === $target['type'] ? '' : (string) ( $target['location'] ?? '' ),
			'label'    => '' === $target['type'] ? '' : (string) ( $target['label'] ?? '' ),
		);
	}

	/**
	 * Whether a template part is a header: its area is header, or it is the theme's "header" part.
	 *
	 * @param string $slug Template part slug.
	 */
	public function is_header_part( $slug ) {
		$slug = (string) $slug;
		if ( '' === $slug ) {
			return false;
		}
		if ( ! array_key_exists( $slug, $this->header_parts ) ) {
			$part                        = function_exists( 'get_block_template' ) ? get_block_template( get_stylesheet() . '//' . $slug, 'wp_template_part' ) : null;
			$this->header_parts[ $slug ] = $part ? 'header' === ( $part->area ?? '' ) : 'header' === $slug;
		}
		return $this->header_parts[ $slug ];
	}

	/**
	 * The stored choice, or null.
	 *
	 * @return array{menu_id:string, type:string, location:string, set_at:int, set_by:int}|null
	 */
	public function stored() {
		$value = get_option( self::OPTION, null );
		if ( ! is_array( $value ) || empty( $value['menu_id'] ) ) {
			return null;
		}
		return array(
			'menu_id'  => (string) $value['menu_id'],
			'type'     => (string) ( $value['type'] ?? '' ),
			'location' => (string) ( $value['location'] ?? '' ),
			'set_at'   => (int) ( $value['set_at'] ?? 0 ),
			'set_by'   => (int) ( $value['set_by'] ?? 0 ),
		);
	}

	/**
	 * Whether the stored choice applies now, and if not, why.
	 *
	 * @return array{set:bool, active:bool, menu_id:string, reason:string, target:array}
	 */
	public function status() {
		$stored = $this->stored();
		$target = $this->target();
		if ( null === $stored ) {
			return array(
				'set'     => false,
				'active'  => false,
				'menu_id' => '',
				'reason'  => '',
				'target'  => $target,
			);
		}
		$reason = '';
		if ( ! $this->menu_exists( $stored['menu_id'] ) ) {
			$reason = 'missing';
		} elseif ( '' === $target['type'] || $target['type'] !== $stored['type'] || $target['location'] !== $stored['location'] ) {
			$reason = 'theme';
		}
		return array(
			'set'     => true,
			'active'  => '' === $reason,
			'menu_id' => $stored['menu_id'],
			'reason'  => $reason,
			'target'  => $target,
		);
	}

	/**
	 * Make a menu the main menu, for the current target.
	 *
	 * @param string $menu_id Menu ID.
	 * @param int    $user_id Who set it.
	 */
	public function save( $menu_id, $user_id ) {
		$target = $this->target();
		update_option(
			self::OPTION,
			array(
				'menu_id'  => (string) $menu_id,
				'type'     => $target['type'],
				'location' => $target['location'],
				'set_at'   => time(),
				'set_by'   => (int) $user_id,
			),
			false
		);
	}

	/**
	 * Undo: nothing is the main menu, so the theme's own menu shows.
	 */
	public function clear() {
		delete_option( self::OPTION );
	}

	/**
	 * Whether an active (not archived) menu with this ID exists.
	 *
	 * @param string $menu_id Menu ID.
	 */
	public function menu_exists( $menu_id ) {
		$menus = ABMM_Data::instance()->get_all();
		return '' !== (string) $menu_id && isset( $menus[ (string) $menu_id ] ) && is_array( $menus[ (string) $menu_id ] );
	}

	/**
	 * Whether a header template part of the block theme contains a Navigation block.
	 */
	private function header_has_navigation() {
		$parts = array();
		if ( function_exists( 'get_block_template' ) ) {
			$header = get_block_template( get_stylesheet() . '//header', 'wp_template_part' );
			if ( $header && 'header' === ( $header->area ?? '' ) ) {
				$parts[] = $header;
			}
		}
		if ( function_exists( 'get_block_templates' ) ) {
			$parts = array_merge( $parts, (array) get_block_templates( array( 'area' => 'header' ), 'wp_template_part' ) );
		}
		foreach ( $parts as $part ) {
			if ( is_object( $part ) && $this->contains_navigation( parse_blocks( (string) ( $part->content ?? '' ) ) ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether parsed blocks contain a core/navigation block at any depth.
	 *
	 * @param array $blocks Parsed blocks.
	 */
	private function contains_navigation( $blocks ) {
		foreach ( (array) $blocks as $block ) {
			if ( ! is_array( $block ) ) {
				continue;
			}
			if ( 'core/navigation' === ( $block['blockName'] ?? '' ) || $this->contains_navigation( $block['innerBlocks'] ?? array() ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether Elementor Pro's theme builder draws the header (so the theme's menu spot never shows).
	 */
	private function builder_header() {
		$module = '\ElementorPro\Modules\ThemeBuilder\Module';
		if ( ! class_exists( $module ) || ! method_exists( $module, 'instance' ) ) {
			return false;
		}
		try {
			$manager = $module::instance()->get_conditions_manager();
			return method_exists( $manager, 'get_documents_for_location' ) && ! empty( $manager->get_documents_for_location( 'header' ) );
		} catch ( \Throwable $e ) {
			return false;
		}
	}
}
